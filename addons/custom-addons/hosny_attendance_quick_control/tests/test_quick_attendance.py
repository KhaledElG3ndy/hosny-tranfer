from datetime import date, datetime

import pytz

from odoo.exceptions import UserError
from odoo.tests.common import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestQuickAttendance(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Attendance = cls.env["hr.attendance"]
        cls.Calendar = cls.env["resource.calendar"]
        cls.Employee = cls.env["hr.employee"]

        cls.calendar = cls.Calendar.create(
            {
                "name": "Quick Attendance Split Shift",
                "company_id": cls.env.company.id,
                "tz": "UTC",
                "two_weeks_calendar": False,
                "attendance_ids": [(5, 0, 0)]
                + [
                    (
                        0,
                        0,
                        {
                            "name": name,
                            "dayofweek": dayofweek,
                            "hour_from": hour_from,
                            "hour_to": hour_to,
                            "day_period": day_period,
                        },
                    )
                    for name, dayofweek, hour_from, hour_to, day_period in [
                        ("Monday Morning", "0", 10.0, 14.0, "morning"),
                        ("Monday Break", "0", 14.0, 16.0, "lunch"),
                        ("Monday Afternoon", "0", 16.0, 20.0, "afternoon"),
                        ("Tuesday Shift", "1", 6.0, 12.0, "full_day"),
                    ]
                ],
            }
        )
        cls.employee = cls.Employee.create(
            {
                "name": "Quick Attendance Employee",
                "tz": "UTC",
                "resource_calendar_id": cls.calendar.id,
                "contract_date_start": date(2026, 1, 1),
                "date_version": date(2026, 1, 1),
            }
        )
        cls.other_employee = cls.Employee.create(
            {
                "name": "Quick Attendance Other Shift",
                "tz": "UTC",
                "resource_calendar_id": cls.calendar.id,
                "contract_date_start": date(2026, 1, 1),
                "date_version": date(2026, 1, 1),
            }
        )
        cls.no_schedule_calendar = cls.Calendar.create(
            {
                "name": "Quick Attendance Empty Calendar",
                "company_id": cls.env.company.id,
                "tz": "UTC",
                "attendance_ids": [(5, 0, 0)],
            }
        )
        cls.no_schedule_employee = cls.Employee.create(
            {
                "name": "Quick Attendance No Schedule",
                "tz": "UTC",
                "resource_calendar_id": cls.no_schedule_calendar.id,
                "contract_date_start": date(2026, 1, 1),
                "date_version": date(2026, 1, 1),
            }
        )

    def _day_attendances(self, employee, target_date):
        return self.Attendance.search(
            [
                ("employee_id", "=", employee.id),
                ("date", "=", target_date),
            ],
            order="check_in",
        )

    def _worked_hours(self, employee, target_date):
        return sum(self._day_attendances(employee, target_date).mapped("worked_hours"))

    def test_full_half_custom_and_clear(self):
        target = date(2026, 8, 17)

        status = self.Attendance.set_quick_attendance(self.employee.id, target, "full_day")
        attendances = self._day_attendances(self.employee, target)
        self.assertEqual(status["type"], "full_day")
        self.assertEqual(len(attendances), 2)
        self.assertAlmostEqual(sum(attendances.mapped("worked_hours")), 8.0)
        self.assertTrue(all(attendances.mapped("quick_attendance_source")))

        status = self.Attendance.set_quick_attendance(self.employee.id, target, "half_day")
        attendances = self._day_attendances(self.employee, target)
        self.assertEqual(status["type"], "half_day")
        self.assertEqual(len(attendances), 1)
        self.assertAlmostEqual(self._worked_hours(self.employee, target), 4.0)

        status = self.Attendance.set_quick_attendance(
            self.employee.id,
            target,
            "custom",
            custom_hours=6.5,
        )
        attendances = self._day_attendances(self.employee, target)
        self.assertEqual(status["type"], "custom")
        self.assertEqual(len(attendances), 2)
        self.assertAlmostEqual(self._worked_hours(self.employee, target), 6.5)
        self.assertEqual(attendances[-1].check_out, datetime(2026, 8, 17, 18, 30))

        status = self.Attendance.set_quick_attendance(
            self.employee.id,
            target,
            "custom",
            custom_hours=3.5,
        )
        attendances = self._day_attendances(self.employee, target)
        self.assertEqual(status["type"], "custom")
        self.assertEqual(len(attendances), 1)
        self.assertAlmostEqual(self._worked_hours(self.employee, target), 3.5)

        status = self.Attendance.set_quick_attendance(self.employee.id, target, "clear")
        self.assertEqual(status["type"], "none")
        self.assertFalse(self._day_attendances(self.employee, target))

    def test_custom_hours_cannot_exceed_schedule(self):
        with self.assertRaises(UserError):
            self.Attendance.set_quick_attendance(
                self.employee.id,
                date(2026, 8, 17),
                "custom",
                custom_hours=8.25,
            )

    def test_no_schedule_and_public_holiday_are_blocked(self):
        with self.assertRaises(UserError):
            self.Attendance.set_quick_attendance(
                self.no_schedule_employee.id,
                date(2026, 8, 17),
                "full_day",
            )

        self.env["resource.calendar.leaves"].create(
            {
                "name": "Quick Attendance Public Holiday",
                "calendar_id": self.calendar.id,
                "company_id": self.env.company.id,
                "resource_id": self.employee.resource_id.id,
                "time_type": "leave",
                "date_from": datetime(2026, 8, 17, 0, 0, 0),
                "date_to": datetime(2026, 8, 18, 0, 0, 0),
            }
        )
        with self.assertRaises(UserError):
            self.Attendance.set_quick_attendance(
                self.employee.id,
                date(2026, 8, 17),
                "full_day",
            )

    def test_existing_open_and_multiple_manual_records_are_blocked(self):
        target = date(2026, 8, 17)
        self.Attendance.create(
            {
                "employee_id": self.employee.id,
                "check_in": datetime(2026, 8, 17, 10, 0, 0),
            }
        )
        with self.assertRaises(UserError):
            self.Attendance.set_quick_attendance(self.employee.id, target, "full_day")
        self._day_attendances(self.employee, target).unlink()

        self.Attendance.create(
            [
                {
                    "employee_id": self.employee.id,
                    "check_in": datetime(2026, 8, 17, 10, 0, 0),
                    "check_out": datetime(2026, 8, 17, 11, 0, 0),
                },
                {
                    "employee_id": self.employee.id,
                    "check_in": datetime(2026, 8, 17, 12, 0, 0),
                    "check_out": datetime(2026, 8, 17, 13, 0, 0),
                },
            ]
        )
        with self.assertRaises(UserError):
            self.Attendance.set_quick_attendance(self.employee.id, target, "full_day")

    def test_previous_date_different_shift_and_bulk(self):
        previous_monday = date(2026, 8, 10)
        status = self.Attendance.set_quick_attendance(
            self.employee.id,
            previous_monday,
            "full_day",
        )
        self.assertEqual(status["type"], "full_day")
        self.assertAlmostEqual(self._worked_hours(self.employee, previous_monday), 8.0)

        tuesday = date(2026, 8, 18)
        status = self.Attendance.set_quick_attendance(
            self.other_employee.id,
            tuesday,
            "full_day",
        )
        self.assertEqual(status["type"], "full_day")
        self.assertAlmostEqual(self._worked_hours(self.other_employee, tuesday), 6.0)

        bulk_result = self.Attendance.set_quick_attendance_batch(
            [self.employee.id, self.other_employee.id, self.no_schedule_employee.id],
            previous_monday,
        )
        self.assertEqual(set(bulk_result["updated"]), {self.employee.id, self.other_employee.id})
        self.assertEqual(len(bulk_result["failed"]), 1)

    def test_timezone_preserves_employee_local_date(self):
        cairo = pytz.timezone("Africa/Cairo")
        calendar = self.Calendar.create(
            {
                "name": "Quick Attendance Cairo",
                "company_id": self.env.company.id,
                "tz": "Africa/Cairo",
                "attendance_ids": [(5, 0, 0)]
                + [
                    (
                        0,
                        0,
                        {
                            "name": "Night Shift",
                            "dayofweek": "0",
                            "hour_from": 1.0,
                            "hour_to": 3.0,
                            "day_period": "full_day",
                        },
                    )
                ],
            }
        )
        employee = self.Employee.create(
            {
                "name": "Quick Attendance Cairo Employee",
                "tz": "Africa/Cairo",
                "resource_calendar_id": calendar.id,
                "contract_date_start": date(2026, 1, 1),
                "date_version": date(2026, 1, 1),
            }
        )
        status = self.Attendance.set_quick_attendance(employee.id, date(2026, 8, 17), "full_day")
        attendance = self._day_attendances(employee, date(2026, 8, 17))
        self.assertEqual(status["type"], "full_day")
        self.assertEqual(len(attendance), 1)
        localized_check_in = pytz.utc.localize(attendance.check_in).astimezone(cairo)
        self.assertEqual(localized_check_in.date(), date(2026, 8, 17))
