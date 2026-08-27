/** @odoo-module **/

import { FloatField, floatField } from "@web/views/fields/float/float_field";
import { formatDate } from "@web/core/l10n/dates";
import { formatFloat } from "@web/views/fields/formatters";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { useEffect, useState } from "@odoo/owl";

function relationalId(value) {
    if (!value) {
        return false;
    }
    if (typeof value === "number") {
        return value;
    }
    if (Array.isArray(value)) {
        return value[0] || false;
    }
    return value.id || false;
}

export class HosnyLiveForecastWidgetField extends FloatField {
    static template = "stock.ForecastWidget";

    setup() {
        super.setup();
        this.actionService = useService("action");
        this.orm = useService("orm");
        this.live = useState({
            forecastAvailability: null,
            forecastExpectedDate: null,
            productQty: null,
        });
        this._refreshToken = 0;

        useEffect(
            () => {
                this._refreshLiveForecastAvailability();
            },
            () => this._dependencyValues()
        );
    }

    _dependencyValues() {
        const data = this.props.record.data;
        const rootData = this.props.record.model?.root?.data || {};
        return [
            relationalId(data.product_id),
            data.product_uom_qty,
            data.product_qty,
            data.quantity,
            relationalId(data.product_uom),
            relationalId(data.product_uom_id),
            relationalId(data.location_id),
            relationalId(rootData.location_id),
            data.state,
            data.picking_code,
        ];
    }

    _sourceLocationId() {
        const data = this.props.record.data;
        const rootData = this.props.record.model?.root?.data || {};
        return relationalId(rootData.location_id) || relationalId(data.location_id);
    }

    async _refreshLiveForecastAvailability() {
        const data = this.props.record.data;
        const productId = relationalId(data.product_id);
        const locationId = this._sourceLocationId();
        const productUomId = relationalId(data.product_uom) || relationalId(data.product_uom_id);

        if (!productId || !productUomId || !["internal", "outgoing"].includes(data.picking_code)) {
            this.live.forecastAvailability = null;
            this.live.forecastExpectedDate = null;
            this.live.productQty = null;
            return;
        }

        const token = ++this._refreshToken;
        const result = await this.orm.call("stock.move", "hosny_get_live_forecast_availability", [
            {
                product_id: productId,
                location_id: locationId,
                product_uom_id: productUomId,
                product_uom_qty: data.product_uom_qty || 0,
            },
        ]);
        if (token !== this._refreshToken) {
            return;
        }
        this.live.forecastAvailability = result.forecast_availability;
        this.live.forecastExpectedDate = result.forecast_expected_date || false;
        this.live.productQty = result.product_qty;
    }

    _floatValue(value) {
        const digits = this.props.record.fields.forecast_availability.digits;
        const options = { digits, thousandsSep: "", decimalPoint: "." };
        return parseFloat(formatFloat(value || 0, options));
    }

    get resId() {
        return this.props.record.resId;
    }

    get forecastExpectedDateValue() {
        if (this.live.forecastExpectedDate !== null) {
            return this.live.forecastExpectedDate;
        }
        return this.props.record.data.forecast_expected_date;
    }

    get forecastExpectedDate() {
        return formatDate(
            this.forecastExpectedDateValue,
            this.props.record.fields.forecast_expected_date
        );
    }

    get forecastIsLate() {
        const dateDeadline = this.props.record.data.date_deadline;
        return Boolean(this.forecastExpectedDateValue && dateDeadline && this.forecastExpectedDateValue > dateDeadline);
    }

    get forecastAvailability() {
        if (this.live.forecastAvailability !== null) {
            return this.live.forecastAvailability;
        }
        return this.props.record.data.forecast_availability;
    }

    get productQty() {
        if (this.live.productQty !== null) {
            return this.live.productQty;
        }
        return this.props.record.data.product_qty;
    }

    get willBeFulfilled() {
        return this._floatValue(this.forecastAvailability) >= this._floatValue(this.productQty);
    }

    async _openReport(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (!this.props.record.resId || !this.props.record.data.is_storable) {
            return;
        }
        const action = await this.orm.call("stock.move", "action_product_forecast_report", [
            this.props.record.resId,
        ]);
        this.actionService.doAction(action);
    }

    get decoration() {
        if (!this.forecastExpectedDate && this.willBeFulfilled) {
            return "text-bg-success";
        } else if (this.forecastExpectedDate && this.willBeFulfilled) {
            return this.forecastIsLate ? "text-bg-danger" : "text-bg-warning";
        }
        return "text-bg-danger";
    }
}

export const hosnyLiveForecastWidgetField = {
    ...floatField,
    component: HosnyLiveForecastWidgetField,
};

registry.category("fields").add("forecast_widget", hosnyLiveForecastWidgetField, { force: true });
