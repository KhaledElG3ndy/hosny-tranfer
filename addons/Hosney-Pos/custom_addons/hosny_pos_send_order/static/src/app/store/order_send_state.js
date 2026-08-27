/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { serializeDateTime } from "@web/core/l10n/dates";
import { Order } from "@point_of_sale/app/store/models";
import { PosStore } from "@point_of_sale/app/services/pos_store";

const { DateTime } = luxon;

function parsePreparationSentAt(value) {
    if (!value) {
        return null;
    }
    const hasTimezone = /([+-]\d{2}:\d{2}|Z)$/.test(value);
    const normalized = value.includes("T") ? value : value.replace(" ", "T");
    const date = new Date(hasTimezone ? normalized : `${normalized}Z`);
    return Number.isNaN(date.getTime()) ? null : date;
}

// =========================
// Order Patch
// =========================
patch(Order.prototype, {
    setup() {
        super.setup(...arguments);
        this.preparationState = this.preparationState || "draft";
        this.preparationSentAt = this.preparationSentAt || false;
    },

    init_from_JSON(json) {
        super.init_from_JSON(...arguments);
        this.preparationState = json.preparation_state || "draft";
        this.preparationSentAt = json.preparation_sent_at || false;
    },

    export_as_JSON() {
        const json = super.export_as_JSON(...arguments);
        json.preparation_state = this.preparationState || "draft";
        json.preparation_sent_at = this.preparationSentAt || false;
        return json;
    },

    markPreparationSent() {
        if (!this.preparationSentAt) {
            this.preparationSentAt = serializeDateTime(DateTime.utc());
        }
        this.preparationState = "sent";
    },

    getPreparationSentDate() {
        return parsePreparationSentAt(this.preparationSentAt);
    },
});

// =========================
// POS Store Patch
// =========================
patch(PosStore.prototype, {

    async sendOrderInPreparationUpdateLastChange(order, cancelled = false) {
        const changes = order.getOrderChanges();
        if (!changes || changes.nbrOfChanges === 0) return false;

        try {
            await this._printToKitchen(order, cancelled);
        } catch (error) {
            console.warn("Kitchen print failed:", error);
        }

        order.markPreparationSent();
        order.updateLastOrderChange();
        order.save_to_db();
        this.ordersToUpdateSet.add(order);

        try {
            await this.sendDraftToServer();
        } catch (e) {
            console.warn("Server sync failed (ignored)");
        }

        return true;
    },

    // =========================
    // 🔥 KITCHEN PRINT
    // =========================
    async _printToKitchen(order) {

        const printers = this.printers || this.unwatched?.printers || [];
        console.log("🔥 Active printers:", printers);

        const lines = order.get_orderlines().filter(l => l.product);

        if (!lines.length) {
            console.warn("❌ No order lines");
            return false;
        }

        let printedAny = false;

        for (const printer of printers) {
            try {

                // 🧠 normalize categories
                const categories = (printer.config?.product_categories_ids || []).map(c => {
                    if (typeof c === "object") return c.id;
                    return c;
                });

                console.log(`🧠 Printer ${printer.config?.name} categories:`, categories);

                // 🔥 filter lines
                const filteredLines = lines.filter(line => {

                    let catId =
                        line.product.pos_categ_id ||
                        line.product.pos_category_id ||
                        line.product.categ?.id ||
                        null;

                    console.log("➡️", line.product.display_name, "cat:", catId);

                    return !categories.length || categories.includes(catId);
                });

                // fallback لو مفيش matching
                const finalLines = filteredLines.length ? filteredLines : lines;

                if (!finalLines.length) {
                    console.log(`⏭️ Printer ${printer.config?.name} skipped`);
                    continue;
                }

                // 🧾 build receipt
                let receipt = "";
                receipt += "====================\n";
                receipt += "     NEW ORDER      \n";
                receipt += "====================\n";

                if (order.getTable()) {
                    receipt += `Table: ${order.getTable().name}\n`;
                }

                receipt += "--------------------\n";

                finalLines.forEach(line => {
                    receipt += `${line.product.display_name} x ${line.quantity}\n`;
                });

                receipt += "--------------------\n";
                receipt += new Date().toLocaleTimeString() + "\n\n\n";

                // ✅ مهم جدًا (DOM element)
                const wrapper = document.createElement("div");

                wrapper.innerHTML = `
                    <div style="font-family: monospace; white-space: pre; font-size:18px;">
                        ${receipt}
                    </div>
                `;

                console.log(`🖨️ Sending to printer: ${printer.config?.name}`);

                const result = await printer.printReceipt(wrapper);

                if (result?.successful) {
                    console.log(`✅ Printed on ${printer.config?.name}`);
                    printedAny = true;
                } else {
                    console.error(`❌ Printer failed: ${printer.config?.name}`, result);
                }

            } catch (e) {
                console.error("❌ Printer error:", e);
            }
        }

        if (!printedAny) {
            console.warn("⚠️ No printers printed anything");
        }

        return printedAny;
    },
});
