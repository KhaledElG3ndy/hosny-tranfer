from odoo import models


class StockPicking(models.Model):
    _inherit = "stock.picking"

    def action_confirm(self):
        self.filtered(lambda picking: picking.picking_type_code == "internal").move_ids._hosny_check_no_negative_stock(
            quantity_mode="demand"
        )
        res = super().action_confirm()
        return res

    def button_validate(self):
        self.filtered(lambda picking: picking.picking_type_code == "internal").move_ids._hosny_check_no_negative_stock(
            quantity_mode="done"
        )
        return super().button_validate()
