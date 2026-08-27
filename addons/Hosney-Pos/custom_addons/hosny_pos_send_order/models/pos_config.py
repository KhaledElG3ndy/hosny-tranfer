from odoo import fields, models


class PosConfig(models.Model):
    _inherit = "pos.config"

    def get_tables_order_count_and_printing_changes(self):
        result = super().get_tables_order_count_and_printing_changes()
        if not result:
            return result

        table_ids = [table["id"] for table in result]
        sent_orders = self.env["pos.order"].search(
            [
                ("state", "=", "draft"),
                ("table_id", "in", table_ids),
                ("preparation_sent_at", "!=", False),
            ],
            order="preparation_sent_at asc",
        )

        sent_by_table = {}
        for order in sent_orders:
            sent_by_table.setdefault(
                order.table_id.id, fields.Datetime.to_string(order.preparation_sent_at)
            )

        for table in result:
            table["preparation_sent_at"] = sent_by_table.get(table["id"])

        return result
