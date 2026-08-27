{
    "name": "تحكم الحضور السريع الذكي",
    "version": "19.0.1.0.0",
    "category": "الموارد البشرية/الحضور",
    "summary": "أزرار سريعة لتسجيل يوم كامل أو نصف يوم أو ساعات مخصصة أو حذف الحضور من شاشة الحضور",
    "author": "مطعم حسني",
    "license": "LGPL-3",
    "depends": [
        "hr_attendance",
        "hosny_attendance_timeline",
    ],
    "assets": {
        "web.assets_backend": [
            "hosny_attendance_quick_control/static/src/views/attendance_timeline/quick_attendance_timeline.js",
            "hosny_attendance_quick_control/static/src/views/attendance_timeline/quick_attendance_timeline.xml",
            "hosny_attendance_quick_control/static/src/scss/quick_attendance.scss",
        ],
    },
    "installable": True,
    "application": False,
}
