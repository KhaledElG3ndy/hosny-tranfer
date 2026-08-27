from odoo import models


class MrpProduction(models.Model):
    _inherit = "mrp.production"

    def action_confirm(self):
        self.move_raw_ids._hosny_check_no_negative_stock(quantity_mode="demand")
        res = super().action_confirm()
        return res

    def button_mark_done(self):
        self.move_raw_ids._hosny_check_no_negative_stock(quantity_mode="done")
        return super().button_mark_done()

    def _post_inventory(self, cancel_backorder=False):
        self.move_raw_ids._hosny_check_no_negative_stock(quantity_mode="done")
        return super()._post_inventory(cancel_backorder=cancel_backorder)
