/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { FloorScreen } from "@pos_restaurant/app/screens/floor_screen/floor_screen";
import { PosOrder } from "@point_of_sale/app/models/pos_order";

console.log("POS Entry Selector JS loaded");

function updateFloorButtonLabel() {
    setTimeout(() => {
        const labelEl = document.querySelector("span.order-button.floor-button > span");
        if (labelEl) {
            labelEl.textContent = "الرجوع للطاولات";
        }
    }, 100);
}

function getOrders(pos) {
    return pos?.getOpenOrders?.() || pos?.orders?.models || pos?.orders || [];
}

function asArray(value) {
    if (!value) {
        return [];
    }
    if (Array.isArray(value)) {
        return Array.from(value);
    }
    if (typeof value.getAll === "function") {
        return value.getAll();
    }
    if (typeof value.values === "function") {
        return Array.from(value.values());
    }
    if (typeof value[Symbol.iterator] === "function") {
        return Array.from(value);
    }
    return Object.values(value);
}

function getRecordId(record) {
    return record?.id || record || null;
}

function normalizeName(name) {
    return (name || "")
        .toString()
        .trim()
        .toLowerCase()
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه");
}

function getConfiguredFloors(pos) {
    const floors = pos?.config?.floor_ids || pos?.floors || pos?.models?.["restaurant.floor"]?.getAll?.() || [];
    const configId = pos?.config?.id;

    return asArray(floors).filter((floor) => {
        if (!floor || floor.active === false) {
            return false;
        }

        const floorConfigIds = asArray(floor.pos_config_ids).map(getRecordId).filter(Boolean);
        return !configId || !floorConfigIds.length || floorConfigIds.includes(configId);
    });
}

function getFirstAvailableFloor(pos) {
    return getConfiguredFloors(pos)[0] || pos?.currentFloor || null;
}

function getOrderTableId(order) {
    return (
        order?.table?.id ||
        order?.table_id?.id ||
        order?.table_id ||
        null
    );
}

function getOrderFloorId(order) {
    return (
        order?.floor?.id ||
        order?.floor_id?.id ||
        order?.floor_id ||
        null
    );
}

function findFloorByNames(pos, candidateNames) {
    const floors = getConfiguredFloors(pos);
    if (!floors.length) return null;
    const names = candidateNames.map(normalizeName);
    return floors.find((floor) => {
        const floorName = normalizeName(floor?.name);
        return names.some((candidate) => floorName.includes(candidate));
    }) || null;
}

function getTakeawayFloor(pos) {
    return findFloorByNames(pos, ["سفري", "takeaway", "تيك اوي", "تيكأواي"]);
}

function isTakeawayFloor(floor) {
    const floorName = normalizeName(floor?.name);
    return (
        /\btakeaway\b/.test(floorName) ||
        floorName.includes("سفري") ||
        floorName.includes("تيك اوي") ||
        floorName.includes("تيكاواي")
    );
}

function getTableLabel(table) {
    return table?.getName?.() || table?.table_number?.toString?.() || table?.name || "";
}

function getTablesById(pos) {
    return pos?.tables_by_id || pos?.models?.["restaurant.table"]?.getAllBy?.("id");
}

function getTableById(pos, tableId) {
    const tablesById = getTablesById(pos);
    if (!tablesById || !tableId) {
        return null;
    }
    return tablesById.get?.(tableId) || tablesById[tableId] || null;
}

function getTableList(pos) {
    const tablesById = getTablesById(pos);
    if (!tablesById) {
        return [];
    }
    return asArray(tablesById);
}

function getDineInFloor(pos) {
    const floors = getConfiguredFloors(pos);
    if (!floors.length) return null;

    const takeawayFloor = getTakeawayFloor(pos);
    const dineInFloors = floors.filter(
        (floor) => floor?.id !== takeawayFloor?.id && !isTakeawayFloor(floor)
    );

    return (
        dineInFloors.find((floor) => {
            const floorName = normalizeName(floor?.name);
            return (
                floorName.includes("ارضي") ||
                floorName.includes("محلي") ||
                /\bground\b/.test(floorName) ||
                /\bdine/.test(floorName)
            );
        }) ||
        dineInFloors.find((floor) => asArray(floor?.table_ids || floor?.tables).length) ||
        dineInFloors[0] ||
        floors[0]
    );
}

function getTableOrdersForTableId(pos, tableId) {
    if (!pos) return [];
    return getOrders(pos).filter((order) => {
        const currentTableId = getOrderTableId(order);
        const lines = order.getOrderlines ? order.getOrderlines() : [];
        const isFinalized = !!order.finalized || !!order.validation_date;
        return currentTableId === tableId && lines.length > 0 && !isFinalized;
    });
}

function parseTableNumber(table) {
    const raw = getTableLabel(table).toString();
    const match = raw.match(/(\d+)/);
    if (match) {
        return parseInt(match[1], 10);
    }
    return Number.MAX_SAFE_INTEGER;
}

function compareTables(a, b) {
    const aNum = parseTableNumber(a);
    const bNum = parseTableNumber(b);
    if (aNum !== bNum) {
        return aNum - bNum;
    }
    return (a.id || 0) - (b.id || 0);
}

function getFirstFreeTableOnFloor(pos, floor) {
    const tables = asArray(floor?.table_ids || floor?.tables);
    if (!pos || !tables.length) return null;
    return tables
        .sort(compareTables)
        .find((table) => !getTableOrdersForTableId(pos, table.id).length) || tables[0] || null;
}

function isEmptyTableOrder(order) {
    if (!order) return false;

    const lines = order.getOrderlines ? order.getOrderlines() : [];
    const hasLines = lines.length > 0;
    const hasTable = !!(order.table || order.table_id);
    const isFinalized = !!order.finalized || !!order.validation_date;

    return hasTable && !hasLines && !isFinalized;
}

function debugOrdersState(pos, label = "DEBUG") {
    const orders = getOrders(pos) || [];

    console.log(`========== ${label} ==========`);

    const mapped = orders.map((order) => {
        const lines = order.getOrderlines ? order.getOrderlines() : [];
        return {
            uid: order.uid,
            name: order.name,
            table_id: getOrderTableId(order),
            floor_id: getOrderFloorId(order),
            lines_count: lines.length,
            finalized: !!order.finalized,
            validation_date: !!order.validation_date,
            is_empty_table_order: isEmptyTableOrder(order),
        };
    });

    console.table(mapped);

    const tables = getTableList(pos);
    if (tables.length) {
        const tableRows = tables.map((table) => ({
            id: table.id,
            name: getTableLabel(table),
            order_count: table.order_count,
        }));
        console.table(tableRows);
    }

    console.log("selectedTable:", pos?.selectedTable);
    console.log("pos.table:", pos?.table);
    console.log("currentOrder:", pos?.getOrder?.());
    console.log(`========== END ${label} ==========`);
}

function recomputeTableCounts(pos) {
    const tables = getTableList(pos);
    if (!tables.length) return;

    console.log("recomputeTableCounts -> START");

    for (const table of tables) {
        table.order_count = 0;
    }

    const orders = getOrders(pos);
    for (const order of orders) {
        const lines = order.getOrderlines ? order.getOrderlines() : [];
        const tableId = getOrderTableId(order);
        const isFinalized = !!order.finalized || !!order.validation_date;

        console.log("Checking order for count:", {
            uid: order.uid,
            tableId,
            lines: lines.length,
            isFinalized,
        });

        const table = getTableById(pos, tableId);
        if (tableId && lines.length > 0 && !isFinalized && table) {
            table.order_count += 1;
        }
    }

    console.table(
        tables.map((table) => ({
            id: table.id,
            name: getTableLabel(table),
            order_count: table.order_count,
        }))
    );

    console.log("recomputeTableCounts -> END");
}

function cleanupEmptyTableOrders(pos) {
    if (!pos || !pos.orders) return;

    const orders = getOrders(pos);
    if (!orders.length) {
        console.log("cleanupEmptyTableOrders -> no orders found");
        return;
    }

    debugOrdersState(pos, "BEFORE CLEANUP");

    const currentOrder = pos.getOrder ? pos.getOrder() : null;
    const toRemove = orders.filter((order) => isEmptyTableOrder(order));

    console.log(
        "Orders marked for removal:",
        toRemove.map((o) => ({
            uid: o.uid,
            name: o.name,
            table_id: getOrderTableId(o),
        }))
    );

    let removedCurrentOrder = false;

    for (const order of toRemove) {
        console.log("Removing empty table order:", {
            uid: order.uid,
            table_id: getOrderTableId(order),
            name: order.name,
        });

        if (currentOrder && order === currentOrder) {
            removedCurrentOrder = true;
        }

        if (typeof pos.removeOrder === "function") {
            pos.removeOrder(order, false);
        } else if (typeof pos.remove_order === "function") {
            pos.remove_order(order);
        }
    }

    if (removedCurrentOrder && !pos.getOrder?.()) {
        console.log("Current order was removed, creating a new one");
        pos.addNewOrder?.();
    }

    debugOrdersState(pos, "AFTER CLEANUP");
}

function getTableStatus(pos, table) {
    const orders = getOrders(pos);

    const relatedOrders = orders.filter((o) => {
        const tableId = getOrderTableId(o);
        const lines = o.getOrderlines ? o.getOrderlines() : [];
        const isFinalized = !!o.finalized || !!o.validation_date;

        return tableId === table.id && lines.length > 0 && !isFinalized;
    });

    console.log("getTableStatus:", {
        table: getTableLabel(table),
        tableId: table.id,
        relatedOrders: relatedOrders.map((o) => ({
            uid: o.uid,
            name: o.name,
            lines: o.getOrderlines ? o.getOrderlines().length : 0,
            table_id: getOrderTableId(o),
        })),
        result: relatedOrders.length ? "occupied" : "free",
    });

    return relatedOrders.length ? "occupied" : "free";
}

patch(PosOrder.prototype, {
    removeOrderline(line) {
        super.removeOrderline(...arguments);

        const lines = this.getOrderlines ? this.getOrderlines() : [];
        const hasTable = !!(this.table || this.table_id);
        const isFinalized = !!this.finalized || !!this.validation_date;

        if (!lines.length && hasTable && !isFinalized) {
            const pos = this.pos;

            setTimeout(() => {
                const freshLines = this.getOrderlines ? this.getOrderlines() : [];
                if (freshLines.length) return;

                console.log("Auto removing empty table order after last line deleted:", this.uid);

                if (typeof pos?.removeOrder === "function") {
                    pos.removeOrder(this, false);
                } else if (typeof pos?.remove_order === "function") {
                    pos.remove_order(this);
                }

                recomputeTableCounts(pos);
            }, 0);
        }
    },

    async setTable(table) {
        const pos = this.pos;
        const oldTableId = getOrderTableId(this);

        console.log("setTable -> BEFORE super", {
            order_uid: this.uid,
            oldTableId,
            targetTable: table?.id || table || null,
            lines: this.getOrderlines ? this.getOrderlines().length : 0,
        });

        debugOrdersState(pos, "BEFORE TRANSFER");

        if (super.setTable) {
            await super.setTable(...arguments);
        }

        this.table = table || null;
        this.table_id = table || null;

        const newTableId = getOrderTableId(this);

        console.log("setTable -> AFTER super", {
            order_uid: this.uid,
            oldTableId,
            newTableId,
            lines: this.getOrderlines ? this.getOrderlines().length : 0,
        });

        debugOrdersState(pos, "AFTER TRANSFER BEFORE CLEANUP");

        setTimeout(() => {
            console.log("setTable -> timeout 0 start");

            cleanupEmptyTableOrders(pos);
            recomputeTableCounts(pos);

            const floorScreen = pos.mainScreen?.component;
            console.log("floorScreen in timeout 0:", floorScreen);
            floorScreen?.render?.();

            debugOrdersState(pos, "AFTER TRANSFER TIMEOUT 0");

            this.trigger?.("change");
        }, 0);

        setTimeout(() => {
            console.log("setTable -> timeout 100 start");

            cleanupEmptyTableOrders(pos);
            recomputeTableCounts(pos);

            const floorScreen = pos.mainScreen?.component;
            console.log("floorScreen in timeout 100:", floorScreen);
            floorScreen?.render?.();

            debugOrdersState(pos, "AFTER TRANSFER TIMEOUT 100");

            this.trigger?.("change");
        }, 100);
    },
});

patch(FloorScreen.prototype, {
    getFloorTone() {
        const floor = this.activeFloor || this.pos?.currentFloor;
        const floorName = (floor?.name || "").toString().trim().toLowerCase();
        if (!floorName) return "";

        // Support English and Arabic naming patterns.
        const isGround =
            /\bground\b/.test(floorName) ||
            floorName.includes("أرض") ||
            floorName.includes("ارضي") ||
            floorName.includes("الدور الارضي") ||
            floorName.includes("الدور الأرضي");
        const isUpper =
            /\bupper\b/.test(floorName) ||
            floorName.includes("علو") ||
            floorName.includes("علوي") ||
            floorName.includes("الدور العلوي");
        const isTakeaway =
            /\btakeaway\b/.test(floorName) ||
            floorName.includes("سفري") ||
            floorName.includes("تيك اوي") ||
            floorName.includes("تيك_اواي") ||
            floorName.includes("تيكأواي");
        const isVip =
            /\bvip\b/.test(floorName) ||
            floorName.includes("vip") ||
            floorName.includes("في اي بي") ||
            floorName.includes("في آي بي");

        if (isGround) return "ground";
        if (isUpper) return "upper";
        if (isTakeaway) return "takeaway";
        if (isVip) return "vip";
        return "";
    },

    refreshFloorState() {
        cleanupEmptyTableOrders(this.pos);
        recomputeTableCounts(this.pos);

        this.render();

        setTimeout(() => {
            cleanupEmptyTableOrders(this.pos);
            recomputeTableCounts(this.pos);

            this.render();
        }, 50);
    },

    setup() {
        super.setup(...arguments);

        if (this.pos.entrySelectorVisible === undefined) {
            this.pos.entrySelectorVisible = true;
        }

        if (this.pos.isCashierMode === undefined) {
            this.pos.isCashierMode = false;
        }

        console.log("FloorScreen patched successfully");

        Promise.resolve().then(() => this.refreshFloorState());
    },

    async onMounted() {
        await super.onMounted?.(...arguments);
        this.refreshFloorState();
    },

    async openCashier() {
        this.pos.entrySelectorVisible = false;
        this.pos.isCashierMode = true;

        document.body.classList.add("pos-cashier-mode");

        const takeawayFloor = getTakeawayFloor(this.pos);
        if (takeawayFloor) {
            this.pos.currentFloor = takeawayFloor;
            this.state.selectedFloorId = takeawayFloor.id;
            this.state.floorBackground = takeawayFloor.background_color || null;
            this.state.selectedTableIds = [];
        }

        let order = this.pos.getOrder();
        if (order) {
            const lines = order.getOrderlines ? order.getOrderlines() : [];
            const orderTableId = getOrderTableId(order);
            const orderTable = getTableById(this.pos, orderTableId);
            const isTakeawayOrder =
                takeawayFloor &&
                orderTable &&
                (orderTable.floor_id?.id === takeawayFloor.id || orderTable.floor?.id === takeawayFloor.id);

            if (!lines.length || !isTakeawayOrder) {
                if (typeof this.pos.removeOrder === "function") {
                    this.pos.removeOrder(order, false);
                } else if (typeof this.pos.remove_order === "function") {
                    this.pos.remove_order(order);
                }
                order = null;
            }
        }

        if (!order) {
            this.pos.addNewOrder();
            order = this.pos.getOrder();
        }

        if (order && takeawayFloor) {
            const targetTable = getFirstFreeTableOnFloor(this.pos, takeawayFloor);
            if (targetTable) {
                order.update?.({ table_id: targetTable });
                if (!order.update) {
                    order.table_id = targetTable;
                }
                order.trigger?.("change");
                this.state.selectedTableIds = [targetTable.id];
            }
        }

        if (typeof this.pos.navigate === "function") {
            this.pos.navigate("ProductScreen", { orderUuid: order.uuid });
        } else {
            this.pos.showScreen("ProductScreen", { orderUuid: order.uuid });
        }
        updateFloorButtonLabel();
    },

    async openDineIn() {
        this.pos.entrySelectorVisible = false;
        this.pos.isCashierMode = false;
        document.body.classList.remove("pos-cashier-mode");

        let floor = null;
        try {
            floor = getDineInFloor(this.pos);
        } catch (error) {
            console.warn("Could not resolve the dine-in floor. Falling back to the first configured floor.", error);
        }

        floor = floor || getFirstAvailableFloor(this.pos);
        if (!floor) {
            console.warn("No dine-in floor is configured.");
            this.render();
            return;
        }
        await this.openFloor(floor);
    },

    async openFloorById(floorId) {
        const floors = getConfiguredFloors(this.pos);
        const floor = floors.find((f) => f.id === floorId) || getDineInFloor(this.pos);

        console.log(
            "Available floors:",
            floors.map((f) => ({
                id: f.id,
                name: f.name,
            }))
        );

        await this.openFloor(floor);
    },

    async openFloor(floor) {
        if (!floor) {
            console.warn("No floor selected for POS floor screen.");
            return;
        }

        console.log("Opening floor:", floor.id, floor.name);

        this.pos.entrySelectorVisible = false;
        this.pos.isCashierMode = false;
        document.body.classList.remove("pos-cashier-mode");

        try {
            await this.pos.unsetTable?.();
        } catch (error) {
            console.warn("Could not unset the current table before opening dine-in floor.", error);
        }

        this.pos.currentFloor = floor;
        this.state.selectedFloorId = floor.id;
        this.state.floorBackground = floor.background_color || null;
        this.state.selectedTableIds = [];

        const currentOrder = this.pos.getOrder?.();
        if (currentOrder && !(currentOrder.isFilledDirectSale && !currentOrder.finalized)) {
            this.pos.setOrder?.(null);
        }

        cleanupEmptyTableOrders(this.pos);
        recomputeTableCounts(this.pos);
        this.render();

        setTimeout(() => {
            cleanupEmptyTableOrders(this.pos);
            recomputeTableCounts(this.pos);
            this.render();
        }, 50);
    },

    getStatusClass(table) {
        const status = getTableStatus(this.pos, table);

        if (status === "occupied") return "table-occupied";
        if (status === "reserved") return "table-reserved";

        return "table-free";
    },
});
