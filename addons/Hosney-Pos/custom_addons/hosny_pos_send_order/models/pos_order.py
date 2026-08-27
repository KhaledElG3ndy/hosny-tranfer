from datetime import datetime, timezone

from odoo import api, fields, models


class PosOrder(models.Model):
    _inherit = "pos.order"

    preparation_state = fields.Selection(
        [("draft", "Draft"), ("sent", "Sent")],
        string="Preparation State",
        default="draft",
        required=True,
        copy=False,
        readonly=True,
        index=True,
    )
    preparation_sent_at = fields.Datetime(
        string="First Sent At",
        copy=False,
        readonly=True,
        index=True,
    )

    @staticmethod
    def _normalize_preparation_sent_at(value):
        if not value:
            return False

        if isinstance(value, str):
            try:
                parsed_value = fields.Datetime.to_datetime(value)
            except ValueError:
                iso_value = value.replace("Z", "+00:00")
                parsed_value = datetime.fromisoformat(iso_value)
        else:
            parsed_value = value

        if parsed_value.tzinfo:
            parsed_value = parsed_value.astimezone(timezone.utc).replace(tzinfo=None)

        return fields.Datetime.to_string(parsed_value)

    @staticmethod
    def _ensure_preparation_defaults(vals):
        if not vals.get("preparation_state"):
            vals["preparation_state"] = "draft"
        if vals.get("preparation_sent_at"):
            vals["preparation_sent_at"] = PosOrder._normalize_preparation_sent_at(
                vals["preparation_sent_at"]
            )
        return vals

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            self._ensure_preparation_defaults(vals)
        return super().create(vals_list)

    def _process_order(self, order, existing_order):
        self._ensure_preparation_defaults(order)
        previous_state = existing_order.preparation_state if existing_order else False
        previous_sent_at = existing_order.preparation_sent_at if existing_order else False
        order_id = super()._process_order(order, existing_order)
        pos_order = self.browse(order_id)

        vals = {}
        if previous_state == "sent" and pos_order.preparation_state != "sent":
            vals["preparation_state"] = "sent"
        if previous_sent_at and pos_order.preparation_sent_at != previous_sent_at:
            vals["preparation_sent_at"] = previous_sent_at
        if vals:
            pos_order.write(vals)

        return order_id

    def _order_fields(self, ui_order):
        vals = super()._order_fields(ui_order)
        vals["preparation_state"] = ui_order.get("preparation_state") or "draft"
        if ui_order.get("preparation_sent_at"):
            vals["preparation_sent_at"] = self._normalize_preparation_sent_at(
                ui_order["preparation_sent_at"]
            )
        return vals

    def _export_for_ui(self, order):
        result = super()._export_for_ui(order)
        result["preparation_state"] = order.preparation_state or "draft"
        result["preparation_sent_at"] = (
            fields.Datetime.to_string(order.preparation_sent_at)
            if order.preparation_sent_at
            else False
        )
        return result
