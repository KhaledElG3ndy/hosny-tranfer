from collections import defaultdict
from datetime import datetime, time, timedelta

import pytz

from odoo import api, fields, models, _
from odoo.exceptions import AccessError, UserError, ValidationError
from odoo.tools import format_datetime


QUICK_ATTENDANCE_TYPES = ("full_day", "half_day", "custom", "clear")
FLOAT_TOLERANCE = 1.0 / 60.0


class HrAttendance(models.Model):
    _inherit = "hr.attendance"

    quick_attendance_source = fields.Boolean(
        string="الحضور السريع",
        readonly=True,
        copy=False,
        index=True,
    )
    quick_attendance_type = fields.Selection(
        [
            ("full_day", "يوم كامل"),
            ("half_day", "نصف يوم"),
            ("custom", "ساعات مخصصة"),
        ],
        string="نوع الحضور السريع",
        readonly=True,
        copy=False,
        index=True,
    )

    @api.model
    def _quick_attendance_parse_date(self, target_date):
        parsed_date = fields.Date.to_date(target_date)
        if not parsed_date:
            raise UserError(_("يرجى اختيار تاريخ حضور صحيح."))
        return parsed_date

    @api.model
    def _quick_attendance_local_day_bounds(self, employee, target_date):
        employee.ensure_one()
        tz = pytz.timezone(employee._get_tz())
        local_start = tz.localize(datetime.combine(target_date, time.min))
        local_stop = tz.localize(datetime.combine(target_date + timedelta(days=1), time.min))
        return local_start, local_stop

    @api.model
    def _quick_attendance_utc_naive(self, value):
        return value.astimezone(pytz.utc).replace(tzinfo=None)

    @api.model
    def _quick_attendance_day_domain(self, employee, target_date):
        local_start, local_stop = self._quick_attendance_local_day_bounds(employee, target_date)
        day_start_utc = self._quick_attendance_utc_naive(local_start)
        day_stop_utc = self._quick_attendance_utc_naive(local_stop)
        return [
            ("employee_id", "=", employee.id),
            ("check_in", "<", day_stop_utc),
            "|",
            ("check_out", "=", False),
            ("check_out", ">", day_start_utc),
        ]

    @api.model
    def _quick_attendance_get_day_attendances(self, employee, target_date):
        return self.search(self._quick_attendance_day_domain(employee, target_date), order="check_in,id")

    @api.model
    def _quick_attendance_check_contract(self, employee, target_date):
        versions_with_contract = employee.sudo().version_ids.filtered("contract_date_start")
        if versions_with_contract and not employee.sudo()._is_in_contract(target_date):
            raise UserError(
                _(
                    "%(employee)s خارج فترة العقد النشط في تاريخ %(date)s.",
                    employee=employee.display_name,
                    date=fields.Date.to_string(target_date),
                )
            )

    @api.model
    def _quick_attendance_schedule_intervals(self, employee, target_date):
        employee.ensure_one()
        self._quick_attendance_check_contract(employee, target_date)
        local_start, local_stop = self._quick_attendance_local_day_bounds(employee, target_date)
        intervals = employee._employee_attendance_intervals(local_start, local_stop)
        items = [
            (start, stop)
            for start, stop, _meta in intervals
            if start and stop and stop > start
        ]
        items.sort(key=lambda interval: interval[0])
        total_hours = sum((stop - start).total_seconds() / 3600.0 for start, stop in items)
        if total_hours <= FLOAT_TOLERANCE:
            raise UserError(
                _(
                    "%(employee)s لا يوجد لديه فترات عمل في تاريخ %(date)s. قد يكون اليوم عطلة، أو إجازة، أو لا يوجد جدول عمل.",
                    employee=employee.display_name,
                    date=fields.Date.to_string(target_date),
                )
            )
        return items, total_hours

    @api.model
    def _quick_attendance_plan_intervals(self, employee, target_date, attendance_type, custom_hours=False):
        if attendance_type not in ("full_day", "half_day", "custom"):
            raise UserError(_("نوع الحضور السريع غير مدعوم."))

        schedule_intervals, scheduled_hours = self._quick_attendance_schedule_intervals(employee, target_date)
        if attendance_type == "full_day":
            requested_hours = scheduled_hours
        elif attendance_type == "half_day":
            requested_hours = scheduled_hours / 2.0
        else:
            try:
                requested_hours = float(custom_hours)
            except (TypeError, ValueError):
                raise UserError(_("يرجى إدخال عدد ساعات صحيح.")) from None
            if requested_hours <= 0:
                raise UserError(_("يجب أن تكون الساعات المخصصة أكبر من صفر."))
            if requested_hours - scheduled_hours > FLOAT_TOLERANCE:
                raise UserError(
                    _(
                        "الساعات المخصصة (%(custom)s س) أكبر من ساعات الجدول (%(scheduled)s س) لهذا اليوم.",
                        custom=round(requested_hours, 2),
                        scheduled=round(scheduled_hours, 2),
                    )
                )

        remaining_hours = requested_hours
        planned = []
        for start, stop in schedule_intervals:
            if remaining_hours <= FLOAT_TOLERANCE:
                break
            interval_hours = (stop - start).total_seconds() / 3600.0
            consumed_hours = min(interval_hours, remaining_hours)
            planned_stop = start + timedelta(hours=consumed_hours)
            if planned_stop > start:
                planned.append((start, planned_stop))
            remaining_hours -= consumed_hours

        if remaining_hours > FLOAT_TOLERANCE:
            raise UserError(_("تعذر توزيع الساعات المطلوبة داخل جدول عمل الموظف."))
        return planned, requested_hours, scheduled_hours

    @api.model
    def _quick_attendance_existing_policy(self, attendances, operation, force=False):
        open_attendances = attendances.filtered(lambda attendance: not attendance.check_out)
        if open_attendances:
            open_attendance = open_attendances[0]
            raise UserError(
                _(
                    "%(employee)s لديه حضور مفتوح منذ %(check_in)s.",
                    employee=open_attendance.employee_id.display_name,
                    check_in=format_datetime(self.env, open_attendance.check_in, dt_format=False),
                )
            )

        if not attendances:
            return "empty"

        quick_attendances = attendances.filtered("quick_attendance_source")
        if len(quick_attendances) == len(attendances):
            return "quick_owned"

        if len(attendances) > 1:
            raise UserError(
                _(
                    "هذا اليوم يحتوي على أكثر من سجل حضور موجود. يرجى مراجعته يدويًا قبل استخدام الحضور السريع."
                )
            )

        if operation == "clear" and not force:
            raise UserError(
                _(
                    "هذا الحضور لم يتم إنشاؤه من الحضور السريع. يرجى تأكيد الإجراء قبل حذفه."
                )
            )

        return "single_existing"

    @api.model
    def _quick_attendance_write_records(self, employee, target_date, attendance_type, custom_hours=False):
        planned_intervals, requested_hours, scheduled_hours = self._quick_attendance_plan_intervals(
            employee,
            target_date,
            attendance_type,
            custom_hours=custom_hours,
        )
        attendances = self._quick_attendance_get_day_attendances(employee, target_date)
        policy = self._quick_attendance_existing_policy(attendances, "set")

        vals_list = [
            {
                "employee_id": employee.id,
                "check_in": self._quick_attendance_utc_naive(start),
                "check_out": self._quick_attendance_utc_naive(stop),
                "in_mode": "manual",
                "out_mode": "manual",
                "quick_attendance_source": True,
                "quick_attendance_type": attendance_type,
            }
            for start, stop in planned_intervals
        ]

        if policy == "single_existing":
            attendances.check_access("write")
            first_vals = vals_list.pop(0)
            attendances.write(first_vals)
            if vals_list:
                self.browse().check_access("create")
                self.create(vals_list)
        else:
            if attendances:
                attendances.check_access("unlink")
                attendances.unlink()
            self.browse().check_access("create")
            self.create(vals_list)

        return {
            "requested_hours": requested_hours,
            "scheduled_hours": scheduled_hours,
        }

    @api.model
    def _quick_attendance_clear_records(self, employee, target_date, force=False):
        attendances = self._quick_attendance_get_day_attendances(employee, target_date)
        if not attendances:
            return
        self._quick_attendance_existing_policy(attendances, "clear", force=force)
        attendances.check_access("unlink")
        attendances.unlink()

    @api.model
    def _quick_attendance_classify(self, employee, target_date, attendances=False):
        if attendances is False:
            attendances = self._quick_attendance_get_day_attendances(employee, target_date)

        status = {
            "employee_id": employee.id,
            "status": "none",
            "type": "none",
            "hours": 0.0,
            "scheduled_hours": 0.0,
            "record_count": len(attendances),
            "quick_owned": bool(attendances) and all(attendances.mapped("quick_attendance_source")),
            "open": False,
            "can_write": self.browse().has_access("create"),
            "message": False,
        }

        open_attendances = attendances.filtered(lambda attendance: not attendance.check_out)
        if open_attendances:
            open_attendance = open_attendances[0]
            status.update(
                {
                    "status": "open",
                    "type": "open",
                    "open": True,
                    "message": _(
                        "مفتوح منذ %(check_in)s",
                        check_in=format_datetime(self.env, open_attendance.check_in, dt_format=False),
                    ),
                }
            )
            return status

        local_start, local_stop = self._quick_attendance_local_day_bounds(employee, target_date)
        day_start_utc = self._quick_attendance_utc_naive(local_start)
        day_stop_utc = self._quick_attendance_utc_naive(local_stop)
        worked_hours = sum(
            attendance._get_worked_hours_in_range(day_start_utc, day_stop_utc)
            for attendance in attendances
        )
        status["hours"] = round(worked_hours, 2)

        try:
            _intervals, scheduled_hours = self._quick_attendance_schedule_intervals(employee, target_date)
            status["scheduled_hours"] = round(scheduled_hours, 2)
        except UserError as error:
            scheduled_hours = 0.0
            status["message"] = str(error)

        if not attendances:
            return status

        if scheduled_hours and abs(worked_hours - scheduled_hours) <= FLOAT_TOLERANCE:
            attendance_type = "full_day"
        elif scheduled_hours and abs(worked_hours - (scheduled_hours / 2.0)) <= FLOAT_TOLERANCE:
            attendance_type = "half_day"
        else:
            attendance_type = "custom"

        status.update(
            {
                "status": attendance_type,
                "type": attendance_type,
                "label": _("%s س", round(worked_hours, 2)),
                "requires_clear_confirmation": bool(attendances) and not status["quick_owned"],
            }
        )
        return status

    @api.model
    def get_quick_attendance_statuses(self, employee_ids, target_date):
        target_date = self._quick_attendance_parse_date(target_date)
        employee_ids = [int(employee_id) for employee_id in employee_ids or [] if employee_id]
        employees = self.env["hr.employee"].browse(employee_ids).exists()
        employees.check_access("read")

        statuses = {}
        if not employees:
            return {"target_date": fields.Date.to_string(target_date), "statuses": statuses}

        bounds_by_employee = {}
        min_day_start_utc = False
        max_day_stop_utc = False
        for employee in employees:
            local_start, local_stop = self._quick_attendance_local_day_bounds(employee, target_date)
            day_start_utc = self._quick_attendance_utc_naive(local_start)
            day_stop_utc = self._quick_attendance_utc_naive(local_stop)
            bounds_by_employee[employee.id] = (day_start_utc, day_stop_utc)
            min_day_start_utc = min(day_start_utc, min_day_start_utc) if min_day_start_utc else day_start_utc
            max_day_stop_utc = max(day_stop_utc, max_day_stop_utc) if max_day_stop_utc else day_stop_utc

        domain = [
            ("employee_id", "in", employees.ids),
            ("check_in", "<", max_day_stop_utc),
            "|",
            ("check_out", "=", False),
            ("check_out", ">", min_day_start_utc),
        ]
        attendances_by_employee = defaultdict(lambda: self.env["hr.attendance"])
        for attendance in self.search(domain, order="employee_id,check_in,id"):
            attendances_by_employee[attendance.employee_id.id] |= attendance

        for employee in employees:
            day_start_utc, day_stop_utc = bounds_by_employee[employee.id]
            day_attendances = attendances_by_employee[employee.id].filtered(
                lambda attendance: attendance.check_in < day_stop_utc
                and (not attendance.check_out or attendance.check_out > day_start_utc)
            )
            statuses[employee.id] = self._quick_attendance_classify(employee, target_date, day_attendances)

        return {
            "target_date": fields.Date.to_string(target_date),
            "statuses": statuses,
        }

    @api.model
    def set_quick_attendance(
        self,
        employee_id,
        target_date,
        attendance_type="full_day",
        custom_hours=False,
        force=False,
    ):
        target_date = self._quick_attendance_parse_date(target_date)
        attendance_type = attendance_type or "full_day"
        if attendance_type not in QUICK_ATTENDANCE_TYPES:
            raise UserError(_("نوع الحضور السريع غير مدعوم."))

        employee = self.env["hr.employee"].browse(int(employee_id)).exists()
        if not employee:
            raise UserError(_("لم يتم العثور على الموظف."))
        employee.check_access("read")

        try:
            if attendance_type == "clear":
                self._quick_attendance_clear_records(employee, target_date, force=force)
            else:
                self._quick_attendance_write_records(
                    employee,
                    target_date,
                    attendance_type,
                    custom_hours=custom_hours,
                )
        except (AccessError, UserError, ValidationError):
            raise
        except Exception as error:
            raise UserError(_("تعذر حفظ الحضور السريع: %s", error)) from error

        return self._quick_attendance_classify(employee, target_date)

    @api.model
    def set_quick_attendance_batch(
        self,
        employee_ids,
        target_date,
        attendance_type="full_day",
        custom_hours=False,
        force=False,
    ):
        target_date = self._quick_attendance_parse_date(target_date)
        employee_ids = [int(employee_id) for employee_id in employee_ids or [] if employee_id]
        employees = self.env["hr.employee"].browse(employee_ids).exists()
        employees.check_access("read")

        result = {
            "target_date": fields.Date.to_string(target_date),
            "updated": [],
            "failed": [],
            "statuses": {},
        }
        for employee in employees:
            try:
                with self.env.cr.savepoint():
                    status = self.set_quick_attendance(
                        employee.id,
                        target_date,
                        attendance_type=attendance_type,
                        custom_hours=custom_hours,
                        force=force,
                    )
                result["updated"].append(employee.id)
                result["statuses"][employee.id] = status
            except (AccessError, UserError, ValidationError) as error:
                result["failed"].append(
                    {
                        "employee_id": employee.id,
                        "employee_name": employee.display_name,
                        "message": str(error),
                    }
                )
        return result
