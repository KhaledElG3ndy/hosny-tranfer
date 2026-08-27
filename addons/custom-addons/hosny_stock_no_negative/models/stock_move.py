from odoo import _, models
from odoo.exceptions import UserError
from odoo.tools.float_utils import float_compare, float_is_zero
from odoo.tools.misc import formatLang


class StockMove(models.Model):
    _inherit = "stock.move"

    def _action_done(self, cancel_backorder=False):
        self._hosny_check_no_negative_stock(quantity_mode="done")
        return super()._action_done(cancel_backorder=cancel_backorder)

    def _hosny_check_no_negative_stock(self, quantity_mode="done"):
        if self.env.context.get("hosny_allow_negative_stock"):
            return

        grouped = self._hosny_get_no_negative_groups(quantity_mode=quantity_mode)
        if not grouped:
            return

        Quant = self.env["stock.quant"]
        errors = []
        for data in grouped.values():
            product = data["product"]
            location = data["location"]
            uom = product.uom_id
            requested_qty = data["requested_qty"]
            available_qty = Quant._get_available_quantity(product, location)
            if quantity_mode == "done":
                available_qty += self._hosny_get_operation_reserved_qty(
                    product,
                    location,
                    data["moves"],
                    available_qty,
                )

            if float_compare(
                requested_qty,
                available_qty,
                precision_rounding=uom.rounding,
            ) > 0:
                errors.append(
                    _(
                        "Cannot complete this operation because requested quantity of %(product)s exceeds available quantity in %(location)s. Requested: %(requested)s %(uom)s, Available: %(available)s %(uom)s.",
                        product=product.display_name,
                        location=location.display_name,
                        requested=formatLang(self.env, requested_qty, digits=2, grouping=False),
                        available=formatLang(self.env, available_qty, digits=2, grouping=False),
                        uom=uom.display_name,
                    )
                )

        if errors:
            if self._hosny_use_simple_mo_negative_message():
                raise UserError("لا يمكن تنفيذ أمر التصنيع: الكمية المطلوبة من بعض المكونات أكبر من المتاح في المخزون.")
            raise UserError("\n".join(errors))

    def _hosny_use_simple_mo_negative_message(self):
        return bool(self.raw_material_production_id)

    def _hosny_get_no_negative_groups(self, quantity_mode="done"):
        grouped = {}
        for move in self.exists():
            if not move._hosny_should_check_no_negative_move():
                continue

            product = move.product_id
            location = move.location_id or move.picking_id.location_id
            if not product or not product.is_storable or not location:
                continue
            if location.usage not in ("internal", "transit"):
                continue

            qty = move._hosny_get_no_negative_requested_qty(quantity_mode)
            if float_is_zero(qty, precision_rounding=product.uom_id.rounding):
                continue

            key = (product.id, location.id)
            if key not in grouped:
                grouped[key] = {
                    "product": product,
                    "location": location,
                    "requested_qty": 0.0,
                    "moves": self.env["stock.move"],
                }
            grouped[key]["requested_qty"] += qty
            grouped[key]["moves"] |= move
        return grouped

    def _hosny_should_check_no_negative_move(self):
        self.ensure_one()
        if self.state in ("done", "cancel"):
            return False
        if self.is_inventory:
            return False
        if self.raw_material_production_id:
            return True
        if self.picking_id:
            return self.picking_id.picking_type_code == "internal"
        return False

    def _hosny_get_no_negative_requested_qty(self, quantity_mode):
        self.ensure_one()
        if quantity_mode == "demand":
            qty = self.product_uom_qty
        else:
            if not self.picked:
                return 0.0
            qty = self.quantity
        return self.product_uom._compute_quantity(
            qty,
            self.product_id.uom_id,
            rounding_method="HALF-UP",
        )

    def _hosny_get_operation_reserved_qty(self, product, location, moves, available_qty):
        reserved_qty = 0.0
        for line in moves.move_line_ids.filtered(
            lambda ml: ml.state not in ("done", "cancel")
            and ml.product_id == product
            and ml.location_id
            and ml.location_id._child_of(location)
        ):
            reserved_qty += line.quantity_product_uom

        if float_is_zero(reserved_qty, precision_rounding=product.uom_id.rounding):
            return 0.0

        quants = self.env["stock.quant"].sudo()._gather(product, location)
        total_reserved_qty = sum(quants.mapped("reserved_quantity"))
        total_on_hand_qty = sum(quants.mapped("quantity"))
        own_reservation_cap = max(total_on_hand_qty - available_qty, 0.0)
        if float_compare(total_reserved_qty, 0.0, precision_rounding=product.uom_id.rounding) <= 0:
            return 0.0
        return min(reserved_qty, total_reserved_qty, own_reservation_cap)
