from odoo import api, fields, models
from odoo.tools.misc import formatLang


class StockMove(models.Model):
    _inherit = "stock.move"

    hosny_source_location_available_qty = fields.Float(
        string="Available in Source Location",
        compute="_compute_hosny_source_location_available",
        digits="Product Unit",
        readonly=True,
    )
    hosny_source_location_available_display = fields.Char(
        string="Available in Source Location",
        compute="_compute_hosny_source_location_available",
        readonly=True,
    )

    @api.depends(
        "product_id",
        "product_id.uom_id",
        "picking_id.location_id",
        "location_id",
        "product_uom",
        "quantity",
        "product_uom_qty",
    )
    def _compute_hosny_source_location_available(self):
        Quant = self.env["stock.quant"]
        for move in self:
            qty = 0.0
            display = ""
            product = move.product_id
            source_location = move.picking_id.location_id or move.location_id
            target_uom = move.product_uom or product.uom_id

            if product and source_location and target_uom:
                qty = Quant._get_available_quantity(product, source_location)
                qty = product.uom_id._compute_quantity(
                    qty,
                    target_uom,
                    rounding_method="HALF-UP",
                )
                display = "%s %s" % (
                    formatLang(self.env, qty, digits=2, grouping=False),
                    target_uom.display_name,
                )

            move.hosny_source_location_available_qty = qty
            move.hosny_source_location_available_display = display

    @api.model
    def hosny_get_live_forecast_availability(self, values):
        """Return live source-location availability for an unsaved move line.

        The standard forecast badge compares forecast_availability against
        product_qty, both in the product's base UoM. Editable one2many rows can
        have unsaved demand/location/UoM values, so the browser passes those
        values here instead of waiting for a saved stock.move recompute.
        """
        product = self.env["product.product"].browse(values.get("product_id")).exists()
        source_location = self.env["stock.location"].browse(values.get("location_id")).exists()
        line_uom = self.env["uom.uom"].browse(values.get("product_uom_id")).exists()
        requested_qty = values.get("product_uom_qty") or 0.0

        if not product:
            return {
                "forecast_availability": False,
                "forecast_expected_date": False,
                "product_qty": 0.0,
            }

        target_uom = product.uom_id
        line_uom = line_uom or target_uom
        product_qty = line_uom._compute_quantity(
            requested_qty,
            target_uom,
            rounding_method="HALF-UP",
        )

        if not product.is_storable:
            return {
                "forecast_availability": product_qty,
                "forecast_expected_date": False,
                "product_qty": product_qty,
            }

        forecast_availability = 0.0
        if source_location:
            forecast_availability = self.env["stock.quant"]._get_available_quantity(
                product,
                source_location,
            )

        return {
            "forecast_availability": forecast_availability,
            "forecast_expected_date": False,
            "product_qty": product_qty,
        }
