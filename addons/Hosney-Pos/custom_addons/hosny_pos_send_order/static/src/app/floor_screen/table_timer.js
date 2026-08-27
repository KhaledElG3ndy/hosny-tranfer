/** @odoo-module */

import { onMounted, onWillUnmount, useState } from "@odoo/owl";
import { patch } from "@web/core/utils/patch";
import { FloorScreen } from "@pos_restaurant/app/screens/floor_screen/floor_screen";

function formatDuration(seconds) {
    const minutes = Math.floor(seconds / 60)
        .toString()
        .padStart(2, "0");
    const remainder = Math.max(0, seconds % 60)
        .toString()
        .padStart(2, "0");
    return `${minutes}:${remainder}`;
}

function parseDateString(value) {
    if (!value) {
        return null;
    }
    const hasTimezone = /([+-]\d{2}:\d{2}|Z)$/.test(value);
    const normalized = value.includes("T") ? value : value.replace(" ", "T");
    const date = new Date(hasTimezone ? normalized : `${normalized}Z`);
    return Number.isNaN(date.getTime()) ? null : date;
}

patch(FloorScreen.prototype, {
    setup() {
        super.setup(...arguments);
        this.timerState = useState({ now: Date.now() });
        onMounted(() => {
            this.timerInterval = setInterval(() => {
                this.timerState.now = Date.now();
            }, 1000);
        });
        onWillUnmount(() => clearInterval(this.timerInterval));
    },

    getTableSentAtDate(table) {
        const localSentDates = this.pos
            .getTableOrders(table.id)
            .map((order) => order.getPreparationSentDate?.())
            .filter((date) => date instanceof Date && !Number.isNaN(date.getTime()));

        if (localSentDates.length) {
            return localSentDates.sort((left, right) => left - right)[0];
        }

        return parseDateString(table.preparation_sent_at);
    },

    hasTableSentPreparation(table) {
        return !!this.getTableSentAtDate(table);
    },

    getTableSentElapsedDisplay(table) {
        const sentAtDate = this.getTableSentAtDate(table);
        if (!sentAtDate) {
            return "";
        }
        const elapsedSeconds = Math.floor((this.timerState.now - sentAtDate.getTime()) / 1000);
        return formatDuration(Math.max(0, elapsedSeconds));
    },
});
