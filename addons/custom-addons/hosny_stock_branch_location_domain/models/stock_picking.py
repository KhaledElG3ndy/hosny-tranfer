from odoo import _, api, fields, models
from odoo.exceptions import ValidationError


class StockPicking(models.Model):
    _inherit = "stock.picking"

    hosny_location_dest_id_domain = fields.Binary(
        compute="_compute_hosny_location_domains",
        readonly=True,
    )
    hosny_restrict_receipt_dest_location = fields.Boolean(
        compute="_compute_hosny_location_domains",
        readonly=True,
    )
    hosny_receipt_dest_root_location_id = fields.Integer(
        compute="_compute_hosny_location_domains",
        readonly=True,
    )

    @api.depends(
        "picking_type_id",
        "picking_type_id.warehouse_id",
        "picking_type_id.warehouse_id.lot_stock_id",
        "picking_type_code",
        "company_id",
        "purchase_id",
        "purchase_id.analytic_account_id",
    )
    def _compute_hosny_location_domains(self):
        for picking in self:
            domain = picking._hosny_get_location_domain("destination")
            warehouse = picking._hosny_get_restricted_warehouse("destination")
            picking.hosny_location_dest_id_domain = domain
            picking.hosny_restrict_receipt_dest_location = bool(domain)
            picking.hosny_receipt_dest_root_location_id = (
                warehouse.lot_stock_id.id
                if picking._hosny_should_restrict_location("destination")
                else False
            )

    @api.onchange("picking_type_id", "location_dest_id")
    def _onchange_hosny_branch_location_ids(self):
        for picking in self:
            if picking.location_dest_id and not picking._hosny_is_valid_branch_location("destination", picking.location_dest_id):
                picking.location_dest_id = False
        if len(self) == 1:
            return {"domain": {"location_dest_id": self._hosny_get_location_domain("destination")}}

    @api.constrains("picking_type_id", "location_dest_id", "company_id", "purchase_id")
    def _check_hosny_branch_location_ids(self):
        self._hosny_validate_branch_location_ids()

    def button_validate(self):
        self._hosny_validate_branch_location_ids()
        return super().button_validate()

    def _hosny_validate_branch_location_ids(self):
        for picking in self:
            branch = picking.purchase_id.analytic_account_id
            if branch and picking.picking_type_id and not picking.picking_type_id._hosny_matches_analytic_branch(branch):
                raise ValidationError(
                    _("Receipt operation type does not belong to the branch of the purchase order.")
                )
            if picking.location_dest_id and not picking._hosny_is_valid_branch_location("destination", picking.location_dest_id):
                raise ValidationError(
                    _("Destination location does not belong to the warehouse/branch of the current operation type.")
                )

    def _hosny_should_restrict_location(self, role):
        self.ensure_one()
        return bool(
            role == "destination"
            and self.picking_type_id
            and self.picking_type_id.code == "incoming"
            and self._hosny_get_restricted_warehouse(role)
        )

    def _hosny_get_location_domain(self, role):
        self.ensure_one()
        if not self._hosny_should_restrict_location(role):
            return []
        allowed_locations = self._hosny_get_allowed_branch_locations(role)
        if allowed_locations:
            return [("id", "in", allowed_locations.ids)]
        warehouse = self._hosny_get_restricted_warehouse(role)
        root_location = warehouse.lot_stock_id
        if not root_location:
            return []
        domain = [
            ("id", "child_of", root_location.id),
            ("usage", "=", "internal"),
        ]
        if self.company_id:
            domain.append(("company_id", "in", [False, self.company_id.id]))
        return domain

    def _hosny_get_allowed_branch_locations(self, role):
        self.ensure_one()
        warehouse = self._hosny_get_restricted_warehouse(role)
        if warehouse and warehouse.hosny_purchase_receipt_location_ids:
            return warehouse.hosny_purchase_receipt_location_ids
        return self.env["stock.location"]

    def _hosny_is_valid_branch_location(self, role, location):
        self.ensure_one()
        if not self._hosny_should_restrict_location(role):
            return True
        if not location or location.usage != "internal":
            return False
        if self.company_id and location.company_id and location.company_id != self.company_id:
            return False
        allowed_locations = self._hosny_get_allowed_branch_locations(role)
        if allowed_locations:
            return location in allowed_locations
        warehouse = self._hosny_get_restricted_warehouse(role)
        return bool(warehouse and warehouse.lot_stock_id and location._child_of(warehouse.lot_stock_id))

    def _hosny_get_restricted_warehouse(self, role):
        self.ensure_one()
        if role != "destination" or not self.picking_type_id or self.picking_type_id.code != "incoming":
            return self.env["stock.warehouse"]
        branch = self.purchase_id.analytic_account_id
        if branch:
            domain = [("hosny_analytic_account_id", "=", branch.id)]
            if self.company_id:
                domain.append(("company_id", "=", self.company_id.id))
            return self.env["stock.warehouse"].search(domain, limit=1)
        return self.picking_type_id.warehouse_id


class StockPickingType(models.Model):
    _inherit = "stock.picking.type"

    def _hosny_should_restrict_branch_location(self, role):
        self.ensure_one()
        return bool(self.warehouse_id and self.code == "incoming" and role == "destination")

    def _hosny_get_branch_location_domain(self, role, company=False):
        self.ensure_one()
        if not self._hosny_should_restrict_branch_location(role):
            return []

        root_location = self.warehouse_id.lot_stock_id
        if not root_location:
            return []

        domain = [
            ("id", "child_of", root_location.id),
            ("usage", "=", "internal"),
        ]
        if company:
            domain.append(("company_id", "in", [False, company.id]))
        elif self.company_id:
            domain.append(("company_id", "in", [False, self.company_id.id]))
        return domain

    def _hosny_location_belongs_to_branch(self, location):
        self.ensure_one()
        root_location = self.warehouse_id.lot_stock_id
        if not root_location:
            return True
        return location._child_of(root_location)
