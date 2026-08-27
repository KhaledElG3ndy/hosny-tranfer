/** @odoo-module **/

import { Component, useState } from "@odoo/owl";
import { Dialog } from "@web/core/dialog/dialog";
import { _t } from "@web/core/l10n/translation";
import { useService } from "@web/core/utils/hooks";
import { usePos } from "@point_of_sale/app/hooks/pos_hook";
import { Orderline } from "@point_of_sale/app/components/orderline/orderline";
import { ControlButtons } from "@point_of_sale/app/screens/product_screen/control_buttons/control_buttons";
import { ReceiptScreen } from "@point_of_sale/app/screens/receipt_screen/receipt_screen";
import { OrderReceipt } from "@point_of_sale/app/screens/receipt_screen/receipt/order_receipt";
import { TextInputPopup } from "@point_of_sale/app/components/popups/text_input_popup/text_input_popup";
import { makeAwaitable } from "@point_of_sale/app/utils/make_awaitable_dialog";
import { formatCurrency } from "@web/core/currency";
import { nbsp } from "@web/core/utils/strings";
import { patch } from "@web/core/utils/patch";

export class HosnyOrderNotePopup extends Component {
    static template = "hosny_pos_receipt.OrderNotePopup";
    static components = { Dialog };
    static props = {
        startingValue: { type: String, optional: true },
        getPayload: Function,
        close: Function,
    };
    static defaultProps = {
        startingValue: "",
    };

    setup() {
        this.state = useState({ note: this.props.startingValue || "" });
    }

    confirm() {
        this.props.getPayload(this.state.note || "");
        this.props.close();
    }
}

export class HosnyOrderNoteButton extends Component {
    static template = "hosny_pos_receipt.OrderNoteButton";
    static props = {};

    setup() {
        this.pos = usePos();
        this.dialog = useService("dialog");
        this.notification = useService("notification");
    }

    get currentOrder() {
        return this.pos.get_order?.() || this.pos.getOrder?.();
    }

    get isDisabled() {
        return !this.currentOrder || this.currentOrder.finalized;
    }

    async click() {
        const order = this.currentOrder;
        if (!order || this.isDisabled) {
            return;
        }

        const note = await makeAwaitable(this.dialog, HosnyOrderNotePopup, {
            startingValue: order.general_customer_note || "",
        });
        if (note === undefined) {
            return;
        }

        if (typeof order.setGeneralCustomerNote === "function") {
            order.setGeneralCustomerNote(note);
        } else {
            order.general_customer_note = note || "";
        }
        this.notification.add(_t("تم تحديث ملاحظات الفاتورة."), { type: "success" });
    }
}

const originalLineScreenValuesGetter = Object.getOwnPropertyDescriptor(Orderline.prototype, "lineScreenValues")?.get;

patch(Orderline.prototype, {
    setup() {
        super.setup(...arguments);
        this.dialog = useService("dialog");
    },

    get lineScreenValues() {
        const vals = originalLineScreenValuesGetter ? originalLineScreenValuesGetter.call(this) : {};
        if (this.props.mode !== "receipt" || !this.line?.currency) {
            return vals;
        }

        const format = (amount) =>
            `${formatCurrency(amount, this.line.currency.id, { noSymbol: true })}${nbsp}${this.line.currency.symbol}`;

        if (vals.price) {
            vals.price = format(this.line.displayPrice);
        }
        if (vals.displayPriceUnit) {
            vals.displayPriceUnit = `${format(this.line.displayPriceUnit)} / ${this.line.product_id?.uom_id?.name || ""}`;
        }
        if (vals.noDiscountPrice) {
            vals.noDiscountPrice = format(this.line.displayPriceNoDiscount);
        }
        return vals;
    },

    async openHosnyLineNote(ev) {
        ev.stopPropagation();
        ev.preventDefault();

        const currentNote =
            this.line.getCustomerNote?.() ||
            this.line.get_customer_note?.() ||
            this.line.customer_note ||
            "";
        const note = await makeAwaitable(this.dialog, TextInputPopup, {
            title: _t("ملاحظات الصنف"),
            placeholder: _t("اكتب ملاحظات هذا الصنف..."),
            rows: 4,
            startingValue: currentNote,
        });
        if (note === undefined) {
            return;
        }

        if (typeof this.line.setCustomerNote === "function") {
            this.line.setCustomerNote(note);
        } else if (typeof this.line.set_customer_note === "function") {
            this.line.set_customer_note(note);
        } else {
            this.line.customer_note = note || "";
        }
    },
});

patch(OrderReceipt.prototype, {
    formatCurrency(amount) {
        const order = this.order;
        if (!order) {
            return formatCurrency(amount, this.pos.currency?.id);
        }
        return `${formatCurrency(amount, order.currency.id, { noSymbol: true })}${nbsp}${order.currency.symbol}`;
    },
});

patch(ReceiptScreen.prototype, {
    async openReceiptNotePopup() {
        const order = this.currentOrder;
        if (!order) {
            return;
        }

        const note = await makeAwaitable(this.dialog, HosnyOrderNotePopup, {
            startingValue: order.general_customer_note || "",
        });
        if (note === undefined) {
            return;
        }

        if (typeof order.setGeneralCustomerNote === "function") {
            order.setGeneralCustomerNote(note);
        } else {
            order.general_customer_note = note || "";
        }
        this.notification.add(_t("تم تحديث ملاحظات الفاتورة."), { type: "success" });
    },
});
