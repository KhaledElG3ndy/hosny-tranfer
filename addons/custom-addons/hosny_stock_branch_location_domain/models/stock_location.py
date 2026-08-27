from odoo import api, models
from odoo.fields import Domain


class StockLocation(models.Model):
    _inherit = "stock.location"

    @api.depends("name", "location_id.complete_name", "usage")
    @api.depends_context("formatted_display_name")
    def _compute_display_name(self):
        for location in self:
            location_sudo = location.sudo()
            parent = location_sudo.location_id.sudo()
            location_name = location_sudo.name or ""
            has_parent = bool(parent) and location_sudo.usage != "view"
            if location.env.context.get("formatted_display_name") and has_parent:
                location.display_name = f"--{parent.complete_name}/--{location_name}"
            elif has_parent:
                location.display_name = f"{parent.complete_name}/{location_name}"
            else:
                location.display_name = location_name

    @api.model
    def name_search(self, name="", domain=None, operator="ilike", limit=100):
        if not self._hosny_is_picking_destination_search_context():
            return super().name_search(name=name, domain=domain, operator=operator, limit=limit)

        search_domain = self._hosny_apply_picking_location_context_domain(domain or [])
        if name:
            search_domain = Domain.AND([
                search_domain,
                Domain.OR([
                    [("complete_name", operator, name)],
                    [("barcode", operator, name)],
                ]),
            ])
        records = self.with_context(hosny_skip_branch_location_search=True).search(search_domain, limit=limit)
        display_names = records._hosny_get_safe_display_names()
        return [(record.id, display_names.get(record.id, record.sudo().name or "")) for record in records]

    @api.model
    def web_name_search(self, name, specification, domain=None, operator="ilike", limit=100):
        if self._hosny_is_picking_destination_search_context() and len(specification) == 1 and "display_name" in specification:
            return [
                {"id": record_id, "display_name": display_name, "__formatted_display_name": display_name}
                for record_id, display_name in self.name_search(name=name, domain=domain, operator=operator, limit=limit)
            ]
        return super().web_name_search(name, specification, domain=domain, operator=operator, limit=limit)

    @api.model
    def _search(
        self,
        domain,
        offset=0,
        limit=None,
        order=None,
        *,
        active_test=True,
        bypass_access=False,
    ):
        if self.env.context.get("hosny_apply_branch_location_search_domain"):
            domain = self._hosny_apply_picking_location_context_domain(domain)
        return super(StockLocation, self.with_context(hosny_skip_branch_location_search=True))._search(
            domain,
            offset=offset,
            limit=limit,
            order=order,
            active_test=active_test,
            bypass_access=bypass_access,
        )

    def _hosny_apply_picking_location_context_domain(self, domain):
        if self.env.context.get("hosny_skip_branch_location_search"):
            return domain

        picking_type_id = self._hosny_get_context_record_id("hosny_stock_picking_type_id")
        location_role = self.env.context.get("hosny_stock_location_role")
        if not picking_type_id or location_role != "destination":
            return domain

        picking_type = self.env["stock.picking.type"].browse(picking_type_id).exists()
        if not picking_type:
            return domain

        extra_domain = picking_type._hosny_get_branch_location_domain(location_role)
        if not extra_domain:
            return domain

        return Domain.AND([domain or [], extra_domain])

    def _hosny_get_context_record_id(self, key):
        value = self.env.context.get(key)
        if isinstance(value, models.BaseModel):
            return value.id
        if isinstance(value, (list, tuple)):
            return value[0] if value else False
        return value

    def _hosny_is_picking_destination_search_context(self):
        return bool(
            self._hosny_get_context_record_id("hosny_stock_picking_type_id")
            and self.env.context.get("hosny_stock_location_role") == "destination"
        )

    def _hosny_get_safe_display_names(self):
        if not self:
            return {}

        self.env.cr.execute(
            """
            SELECT loc.id,
                   loc.name,
                   loc.usage,
                   loc.location_id,
                   parent.complete_name AS parent_complete_name
              FROM stock_location loc
         LEFT JOIN stock_location parent ON parent.id = loc.location_id
             WHERE loc.id = ANY(%s)
            """,
            [self.ids],
        )
        by_id = {}
        formatted = self.env.context.get("formatted_display_name")
        for row in self.env.cr.dictfetchall():
            name = row["name"] or ""
            has_parent = bool(row["location_id"]) and row["usage"] != "view"
            parent_name = row["parent_complete_name"] or ""
            if formatted and has_parent:
                by_id[row["id"]] = f"--{parent_name}/--{name}" if parent_name else name
            elif has_parent:
                by_id[row["id"]] = f"{parent_name}/{name}" if parent_name else name
            else:
                by_id[row["id"]] = name
        return by_id
