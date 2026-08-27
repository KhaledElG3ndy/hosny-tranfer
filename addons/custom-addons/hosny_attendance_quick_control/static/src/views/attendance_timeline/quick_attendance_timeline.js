import { ConfirmationDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";
import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import { useExternalListener } from "@odoo/owl";

import { AttendanceTimelineController } from "@hosny_attendance_timeline/views/attendance_timeline/attendance_timeline_controller";
import { AttendanceTimelineRenderer } from "@hosny_attendance_timeline/views/attendance_timeline/attendance_timeline_renderer";

const { DateTime } = luxon;

const EMPTY_STATUS = Object.freeze({
    type: "none",
    status: "none",
    hours: 0,
    message: false,
    can_write: true,
});

function errorMessage(error) {
    return error?.data?.message || _t("تعذر حفظ الحضور السريع.");
}

function uniqueIntegerIds(ids) {
    const seen = new Set();
    const result = [];
    for (const id of ids || []) {
        const employeeId = Number(id);
        if (Number.isInteger(employeeId) && employeeId > 0 && !seen.has(employeeId)) {
            seen.add(employeeId);
            result.push(employeeId);
        }
    }
    return result;
}

function quickStatus(statuses, employeeId) {
    return statuses?.[String(employeeId)] || statuses?.[employeeId] || EMPTY_STATUS;
}

function roundedHours(value) {
    const hours = Number(value || 0);
    return Math.round(hours * 100) / 100;
}

Object.assign(AttendanceTimelineRenderer.props, {
    quickAttendanceStatuses: { type: Object, optional: true },
    quickAttendanceLoadingByEmployee: { type: Object, optional: true },
    quickAttendanceBulkLoading: { type: Boolean, optional: true },
    quickAttendanceVisibleEmployeeIds: { type: Array, optional: true },
    quickAttendanceTargetDate: { type: String, optional: true },
    onQuickAttendanceAction: { type: Function, optional: true },
    onQuickAttendanceClear: { type: Function, optional: true },
    onQuickAttendanceBulkFullDay: { type: Function, optional: true },
    onQuickAttendanceTargetDateChange: { type: Function, optional: true },
});

patch(AttendanceTimelineRenderer.prototype, {
    setup() {
        super.setup(...arguments);
        this.quickAttendanceNotification = useService("notification");
        this.state.quickAttendanceMenuEmployeeId = false;
        this.state.quickAttendanceCustomOpen = false;
        this.state.quickAttendanceCustomHours = "";
        useExternalListener(window, "click", () => this.closeQuickAttendanceMenu());
    },

    noop() {},

    quickAttendanceVisibleCount() {
        return (this.props.quickAttendanceVisibleEmployeeIds || []).length;
    },

    quickAttendanceBulkTitle() {
        const count = this.quickAttendanceVisibleCount();
        return count
            ? _t("تسجيل يوم كامل في %s لعدد %s موظف", this.quickAttendanceSelectedDateLabel(), count)
            : _t("لا يوجد موظفون");
    },

    quickAttendanceDateOptions() {
        const options = [];
        let day = this.props.rangeStart.startOf("day");
        const end = this.props.rangeEnd.startOf("day");
        const today = DateTime.now();
        while (day < end) {
            const label = day.hasSame(today, "day")
                ? _t("اليوم - %s", this.quickAttendanceDateLabel(day))
                : this.quickAttendanceDateLabel(day);
            options.push({
                value: day.toISODate(),
                label,
            });
            day = day.plus({ days: 1 });
        }
        return options;
    },

    quickAttendanceDateLabel(date) {
        return date.setLocale("ar").toLocaleString({
            weekday: "short",
            day: "numeric",
            month: "short",
        });
    },

    quickAttendanceSelectedDateLabel() {
        const selectedDate = DateTime.fromISO(this.props.quickAttendanceTargetDate || "");
        return selectedDate.isValid ? this.quickAttendanceDateLabel(selectedDate) : _t("اليوم");
    },

    quickAttendanceDateSelectorTitle() {
        return _t("تاريخ تسجيل الحضور");
    },

    quickAttendanceStatus(employee) {
        return quickStatus(this.props.quickAttendanceStatuses, employee.id);
    },

    quickAttendanceType(employee) {
        return this.quickAttendanceStatus(employee).type || "none";
    },

    quickAttendanceLoading(employee) {
        return Boolean(this.props.quickAttendanceLoadingByEmployee?.[String(employee.id)]);
    },

    quickAttendanceDisabled(employee) {
        const status = this.quickAttendanceStatus(employee);
        return this.quickAttendanceLoading(employee) || status.open || status.can_write === false;
    },

    quickAttendanceCheckClass(employee) {
        return `o_hqa_check o_hqa_type_${this.quickAttendanceType(employee)}`;
    },

    quickAttendanceMenuItemClass(employee, type) {
        const selected = this.quickAttendanceType(employee) === type ? " o_hqa_selected" : "";
        return `o_hqa_menu_item${selected}`;
    },

    quickAttendanceHoursLabel(employee) {
        const hours = roundedHours(this.quickAttendanceStatus(employee).hours);
        return hours ? `${hours} س` : "";
    },

    quickAttendanceTitle(employee) {
        const status = this.quickAttendanceStatus(employee);
        if (status.message) {
            return status.message;
        }
        if (status.type === "full_day") {
            return _t("يوم كامل");
        }
        if (status.type === "half_day") {
            return _t("نصف يوم");
        }
        if (status.type === "custom") {
            return _t("ساعات مخصصة: %s", this.quickAttendanceHoursLabel(employee));
        }
        if (status.type === "open") {
            return _t("حضور مفتوح");
        }
        return _t("اضغط لتسجيل يوم كامل في %s", this.quickAttendanceSelectedDateLabel());
    },

    quickAttendanceOptionsTitle() {
        return _t("خيارات الحضور السريع");
    },

    quickAttendanceCustomMenuLabel(employee) {
        return this.quickAttendanceType(employee) === "custom" && this.quickAttendanceHoursLabel(employee)
            ? this.quickAttendanceHoursLabel(employee)
            : _t("ساعات مخصصة");
    },

    quickAttendanceMenuOpen(employee) {
        return this.state.quickAttendanceMenuEmployeeId === employee.id;
    },

    closeQuickAttendanceMenu() {
        this.state.quickAttendanceMenuEmployeeId = false;
        this.state.quickAttendanceCustomOpen = false;
        this.state.quickAttendanceCustomHours = "";
    },

    toggleQuickAttendanceMenu(employee, event) {
        event.preventDefault();
        event.stopPropagation();
        if (this.quickAttendanceDisabled(employee)) {
            return;
        }
        const isOpen = this.quickAttendanceMenuOpen(employee);
        this.state.quickAttendanceMenuEmployeeId = isOpen ? false : employee.id;
        this.state.quickAttendanceCustomOpen = false;
        this.state.quickAttendanceCustomHours = "";
    },

    onQuickAttendanceDirectClick(employee, event) {
        event.preventDefault();
        event.stopPropagation();
        if (this.quickAttendanceDisabled(employee)) {
            return;
        }
        if (this.quickAttendanceType(employee) === "full_day") {
            this.clearQuickAttendance(employee);
            return;
        }
        this.applyQuickAttendance(employee, "full_day");
    },

    applyQuickAttendance(employee, attendanceType) {
        this.closeQuickAttendanceMenu();
        return this.props.onQuickAttendanceAction?.(employee.id, attendanceType);
    },

    clearQuickAttendance(employee) {
        this.closeQuickAttendanceMenu();
        return this.props.onQuickAttendanceClear?.(employee.id);
    },

    openQuickAttendanceCustom(employee, event) {
        event.preventDefault();
        event.stopPropagation();
        this.state.quickAttendanceMenuEmployeeId = employee.id;
        this.state.quickAttendanceCustomOpen = true;
        this.state.quickAttendanceCustomHours = this.quickAttendanceStatus(employee).hours || "";
    },

    onQuickAttendanceCustomKeydown(event) {
        if (event.key === "Escape") {
            event.preventDefault();
            this.closeQuickAttendanceMenu();
            return;
        }
        if (event.key !== "Enter") {
            return;
        }
        event.preventDefault();
        const employee = this.props.employees.find(
            (item) => item.id === this.state.quickAttendanceMenuEmployeeId
        );
        if (employee) {
            this.applyQuickAttendanceCustom(employee);
        }
    },

    applyQuickAttendanceCustom(employee) {
        const customHours = Number(this.state.quickAttendanceCustomHours);
        if (!Number.isFinite(customHours) || customHours <= 0) {
            this.quickAttendanceNotification.add(_t("أدخل عدد ساعات أكبر من صفر."), {
                type: "warning",
            });
            return;
        }
        this.closeQuickAttendanceMenu();
        return this.props.onQuickAttendanceAction?.(employee.id, "custom", customHours);
    },

    onQuickAttendanceBulkFullDay(event) {
        event.preventDefault();
        event.stopPropagation();
        return this.props.onQuickAttendanceBulkFullDay?.();
    },

    onQuickAttendanceDateChanged(event) {
        event.preventDefault();
        event.stopPropagation();
        return this.props.onQuickAttendanceTargetDateChange?.(event.target.value);
    },
});

patch(AttendanceTimelineController.prototype, {
    setup() {
        super.setup(...arguments);
        this.state.quickAttendanceStatuses = {};
        this.state.quickAttendanceLoadingByEmployee = {};
        this.state.quickAttendanceBulkLoading = false;
        this.state.quickAttendanceTargetDate = this.quickAttendanceDefaultTargetDate();
        this.quickAttendanceStatusKey = "";
    },

    get rendererProps() {
        return {
            ...super.rendererProps,
            quickAttendanceStatuses: this.state.quickAttendanceStatuses,
            quickAttendanceLoadingByEmployee: this.state.quickAttendanceLoadingByEmployee,
            quickAttendanceBulkLoading: this.state.quickAttendanceBulkLoading,
            quickAttendanceVisibleEmployeeIds: this.visibleEmployeeIds,
            quickAttendanceTargetDate: this.state.quickAttendanceTargetDate,
            onQuickAttendanceAction: (...args) => this.quickAttendanceApply(...args),
            onQuickAttendanceClear: (...args) => this.quickAttendanceClear(...args),
            onQuickAttendanceBulkFullDay: () => this.quickAttendanceConfirmBulkFullDay(),
            onQuickAttendanceTargetDateChange: (...args) =>
                this.quickAttendanceSetTargetDate(...args),
        };
    },

    quickAttendanceDateInRange(dateString) {
        const date = DateTime.fromISO(dateString || "").startOf("day");
        if (!date.isValid) {
            return false;
        }
        const { start, end } = this.range;
        return date >= start.startOf("day") && date < end.startOf("day");
    },

    quickAttendanceDefaultTargetDate() {
        const today = DateTime.now().toISODate();
        if (this.quickAttendanceDateInRange(today)) {
            return today;
        }
        if (this.quickAttendanceDateInRange(this.state.focusDate)) {
            return this.state.focusDate;
        }
        return this.range.start.toISODate();
    },

    quickAttendanceDateLabel(dateString) {
        const date = DateTime.fromISO(dateString || "");
        return date.isValid
            ? date.setLocale("ar").toLocaleString({
                  weekday: "short",
                  day: "numeric",
                  month: "short",
              })
            : dateString;
    },

    quickAttendanceNormalizeTargetDate() {
        if (!this.quickAttendanceDateInRange(this.state.quickAttendanceTargetDate)) {
            this.state.quickAttendanceTargetDate = this.quickAttendanceDefaultTargetDate();
            this.state.quickAttendanceStatuses = {};
            this.quickAttendanceStatusKey = "";
        }
        return this.state.quickAttendanceTargetDate;
    },

    quickAttendanceSetTargetDate(dateString) {
        if (!this.quickAttendanceDateInRange(dateString)) {
            this.notification.add(_t("اختر تاريخًا من الأيام المتاحة فقط."), {
                title: _t("تاريخ الحضور"),
                type: "warning",
            });
            return;
        }
        if (this.state.quickAttendanceTargetDate === dateString) {
            return;
        }
        this.state.quickAttendanceTargetDate = dateString;
        this.state.quickAttendanceStatuses = {};
        this.quickAttendanceStatusKey = "";
        return this.quickAttendanceLoadStatuses(this.visibleEmployeeIds, { force: true });
    },

    onVisibleEmployees(employeeIds) {
        const result = super.onVisibleEmployees(...arguments);
        this.quickAttendanceLoadStatuses(employeeIds).catch((error) =>
            this.ignoreDestroyedError(error)
        );
        return result;
    },

    async loadEmployees() {
        const result = await super.loadEmployees(...arguments);
        this.quickAttendanceNormalizeTargetDate();
        this.quickAttendanceStatusKey = "";
        await this.quickAttendanceLoadStatuses(this.visibleEmployeeIds, { force: true });
        return result;
    },

    reloadVisibleAttendances() {
        this.quickAttendanceNormalizeTargetDate();
        const result = super.reloadVisibleAttendances(...arguments);
        this.quickAttendanceStatusKey = "";
        this.quickAttendanceLoadStatuses(this.visibleEmployeeIds, { force: true }).catch((error) =>
            this.ignoreDestroyedError(error)
        );
        return result;
    },

    goToday() {
        this.state.quickAttendanceTargetDate = DateTime.now().toISODate();
        return super.goToday(...arguments);
    },

    onDateChanged(event) {
        const date = DateTime.fromISO(event.target.value);
        if (date.isValid) {
            this.state.quickAttendanceTargetDate = date.toISODate();
        }
        return super.onDateChanged(...arguments);
    },

    async quickAttendanceLoadStatuses(employeeIds, { force = false } = {}) {
        if (this.isDestroyed) {
            return;
        }
        const ids = uniqueIntegerIds(employeeIds);
        if (!ids.length) {
            return;
        }
        const targetDate = this.quickAttendanceNormalizeTargetDate();
        const key = `${targetDate}:${ids.join(",")}`;
        if (!force && this.quickAttendanceStatusKey === key) {
            return;
        }
        this.quickAttendanceStatusKey = key;
        try {
            const result = await this.orm.call(
                "hr.attendance",
                "get_quick_attendance_statuses",
                [],
                {
                    employee_ids: ids,
                    target_date: targetDate,
                    context: this.activeContext,
                }
            );
            if (this.isDestroyed) {
                return;
            }
            if (this.state.quickAttendanceTargetDate !== targetDate) {
                return;
            }
            this.quickAttendanceMergeStatuses(result.statuses || {});
        } catch (error) {
            this.quickAttendanceStatusKey = "";
            if (this.isDestroyed || error?.message === "Component is destroyed") {
                return;
            }
        }
    },

    quickAttendanceMergeStatuses(statuses) {
        this.state.quickAttendanceStatuses = {
            ...this.state.quickAttendanceStatuses,
            ...statuses,
        };
    },

    quickAttendanceSetEmployeeLoading(employeeId, loading) {
        const nextLoading = { ...this.state.quickAttendanceLoadingByEmployee };
        if (loading) {
            nextLoading[String(employeeId)] = true;
        } else {
            delete nextLoading[String(employeeId)];
        }
        this.state.quickAttendanceLoadingByEmployee = nextLoading;
    },

    async quickAttendanceApply(employeeId, attendanceType, customHours = false, force = false) {
        if (this.isDestroyed) {
            return;
        }
        this.quickAttendanceSetEmployeeLoading(employeeId, true);
        const targetDate = this.quickAttendanceNormalizeTargetDate();
        try {
            const status = await this.rawOrm.call(
                "hr.attendance",
                "set_quick_attendance",
                [],
                {
                    employee_id: employeeId,
                    target_date: targetDate,
                    attendance_type: attendanceType,
                    custom_hours: customHours,
                    force,
                    context: this.activeContext,
                }
            );
            if (this.state.quickAttendanceTargetDate === targetDate) {
                this.quickAttendanceMergeStatuses({ [employeeId]: status });
            }
            await this.reloadVisibleAttendances();
        } catch (error) {
            this.notification.add(errorMessage(error), {
                title: _t("خطأ في الحضور"),
                type: "danger",
            });
            await this.safeRefreshDashboard();
        } finally {
            this.quickAttendanceSetEmployeeLoading(employeeId, false);
        }
    },

    quickAttendanceClear(employeeId) {
        const status = quickStatus(this.state.quickAttendanceStatuses, employeeId);
        if (status.requires_clear_confirmation) {
            this.dialogService.add(ConfirmationDialog, {
                title: _t("حذف الحضور"),
                body: _t("هذا الحضور لم يتم إنشاؤه من الحضور السريع. هل تريد حذفه على أي حال؟"),
                confirmLabel: _t("حذف"),
                confirm: async () => this.quickAttendanceApply(employeeId, "clear", false, true),
                cancel: () => {},
            });
            return;
        }
        return this.quickAttendanceApply(employeeId, "clear");
    },

    quickAttendanceConfirmBulkFullDay() {
        const employeeIds = uniqueIntegerIds(this.visibleEmployeeIds);
        if (!employeeIds.length || this.state.quickAttendanceBulkLoading) {
            return;
        }
        this.dialogService.add(ConfirmationDialog, {
            title: _t("الحضور السريع"),
            body: _t(
                "هل تريد تسجيل يوم كامل في %s لعدد %s موظف؟",
                this.quickAttendanceDateLabel(this.quickAttendanceNormalizeTargetDate()),
                employeeIds.length
            ),
            confirmLabel: _t("تأكيد"),
            confirm: async () => this.quickAttendanceApplyBulkFullDay(employeeIds),
            cancel: () => {},
        });
    },

    async quickAttendanceApplyBulkFullDay(employeeIds) {
        if (this.isDestroyed) {
            return;
        }
        const ids = uniqueIntegerIds(employeeIds);
        if (!ids.length) {
            return;
        }
        this.state.quickAttendanceBulkLoading = true;
        const targetDate = this.quickAttendanceNormalizeTargetDate();
        try {
            const result = await this.rawOrm.call(
                "hr.attendance",
                "set_quick_attendance_batch",
                [],
                {
                    employee_ids: ids,
                    target_date: targetDate,
                    attendance_type: "full_day",
                    context: this.activeContext,
                }
            );
            if (this.state.quickAttendanceTargetDate === targetDate) {
                this.quickAttendanceMergeStatuses(result.statuses || {});
            }
            await this.reloadVisibleAttendances();
            if (result.failed?.length) {
                const firstError = result.failed[0];
                this.notification.add(
                    _t("تم تحديث %(updated)s موظف. فشل %(failed)s. أول خطأ: %(message)s", {
                        updated: (result.updated || []).length,
                        failed: result.failed.length,
                        message: firstError.message,
                    }),
                    {
                        title: _t("الحضور السريع"),
                        type: "warning",
                    }
                );
            } else {
                this.notification.add(
                    _t(
                        "تم تسجيل يوم كامل للموظفين في %s.",
                        this.quickAttendanceDateLabel(targetDate)
                    ),
                    {
                        type: "success",
                    }
                );
            }
        } catch (error) {
            this.notification.add(errorMessage(error), {
                title: _t("خطأ في الحضور"),
                type: "danger",
            });
            await this.safeRefreshDashboard();
        } finally {
            this.state.quickAttendanceBulkLoading = false;
        }
    },
});
