from collections import OrderedDict

from odoo import api, models
from odoo.exceptions import UserError


VALIDATION_TITLE = "لا يمكن تأكيد أمر الشراء"
VALIDATION_BODY = "يرجى تصحيح الأخطاء التالية:"
QTY_ISSUE = "الكمية يجب أن تكون أكبر من صفر."
PRICE_ISSUE = "سعر الوحدة يجب أن يكون أكبر من صفر."
DUPLICATE_ISSUE = "المنتج مكرر داخل أمر الشراء."


class PurchaseOrder(models.Model):
    _inherit = "purchase.order"

    def _hosny_line_validation_product_lines(self):
        self.ensure_one()
        return self.order_line.filtered(lambda line: not line.display_type and line.product_id)

    def _hosny_format_validation_product_name(self, product):
        product_name = product.with_context(display_default_code=False).display_name or product.display_name
        return "%s [%s]" % (product_name, product.default_code) if product.default_code else product_name

    def _hosny_add_product_issue(self, grouped_errors, product, issue):
        product_id = product.id
        if product_id not in grouped_errors:
            grouped_errors[product_id] = {
                "product": product,
                "issues": [],
            }
        if issue not in grouped_errors[product_id]["issues"]:
            grouped_errors[product_id]["issues"].append(issue)

    def _hosny_collect_purchase_line_validation_errors(self):
        grouped_errors = OrderedDict()
        for order in self:
            product_lines = {}
            for line in order._hosny_line_validation_product_lines():
                if line.product_qty <= 0:
                    order._hosny_add_product_issue(grouped_errors, line.product_id, QTY_ISSUE)
                if line.price_unit <= 0:
                    order._hosny_add_product_issue(grouped_errors, line.product_id, PRICE_ISSUE)
                product_lines.setdefault(line.product_id.id, self.env["purchase.order.line"])
                product_lines[line.product_id.id] |= line

            for product_id, lines in product_lines.items():
                if len(lines) > 1:
                    order._hosny_add_product_issue(grouped_errors, lines[0].product_id, DUPLICATE_ISSUE)
        return grouped_errors

    def _hosny_format_purchase_line_validation_message(self, grouped_errors):
        message_parts = [VALIDATION_BODY]
        for error in grouped_errors.values():
            product_name = self._hosny_format_validation_product_name(error["product"])
            message_parts.append("")
            message_parts.append("• %s" % product_name)
            message_parts.extend("  - %s" % issue for issue in error["issues"])
        return "\n".join(message_parts)

    def _hosny_check_purchase_order_lines_before_confirm(self):
        orders = self.filtered(lambda order: order.state not in ("cancel",))
        for order in orders:
            grouped_errors = order._hosny_collect_purchase_line_validation_errors()
            if grouped_errors:
                raise UserError(
                    "%s\n\n%s"
                    % (
                        VALIDATION_TITLE,
                        order._hosny_format_purchase_line_validation_message(grouped_errors),
                    )
                )

    def button_confirm(self):
        self.filtered(lambda order: order.state in ("draft", "sent"))._hosny_check_purchase_order_lines_before_confirm()
        return super().button_confirm()


class PurchaseOrderLine(models.Model):
    _inherit = "purchase.order.line"

    def _hosny_is_same_purchase_line(self, other_line):
        self.ensure_one()
        if other_line == self:
            return True
        if other_line.id and self.id and other_line.id == self.id:
            return True
        if other_line._origin and self._origin and other_line._origin.id and other_line._origin.id == self._origin.id:
            return True
        return False

    def _hosny_duplicate_product_lines(self):
        self.ensure_one()
        if not self.order_id or not self.product_id:
            return self.env["purchase.order.line"]
        return self.order_id.order_line.filtered(
            lambda item: (
                not item.display_type
                and item.product_id == self.product_id
                and not self._hosny_is_same_purchase_line(item)
            )
        )

    def _hosny_current_line_issue(self, issue):
        grouped_errors = OrderedDict()
        for line in self.filtered(lambda item: not item.display_type and item.product_id):
            line.order_id._hosny_add_product_issue(grouped_errors, line.product_id, issue)
        return grouped_errors

    def _hosny_warning_response(self, grouped_errors):
        if grouped_errors and self[:1].order_id:
            return {
                "warning": {
                    "title": VALIDATION_TITLE,
                    "message": self[:1].order_id._hosny_format_purchase_line_validation_message(grouped_errors),
                }
            }
        return {}

    @api.onchange("product_id")
    def _onchange_hosny_purchase_line_product_validation(self):
        grouped_errors = OrderedDict()
        for line in self.filtered(lambda item: not item.display_type and item.product_id):
            if line._hosny_duplicate_product_lines():
                line.order_id._hosny_add_product_issue(grouped_errors, line.product_id, DUPLICATE_ISSUE)
        return self._hosny_warning_response(grouped_errors)

    @api.onchange("product_qty")
    def _onchange_hosny_purchase_line_quantity_validation(self):
        if self[:1].product_id and not self[:1].display_type and self[:1].product_qty <= 0:
            return self._hosny_warning_response(self._hosny_current_line_issue(QTY_ISSUE))
        return {}

    @api.onchange("price_unit")
    def _onchange_hosny_purchase_line_price_validation(self):
        if self[:1].product_id and not self[:1].display_type and self[:1].price_unit <= 0:
            return self._hosny_warning_response(self._hosny_current_line_issue(PRICE_ISSUE))
        return {}
