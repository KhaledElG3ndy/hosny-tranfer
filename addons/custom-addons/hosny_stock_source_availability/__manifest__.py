{
    "name": "Hosny Stock Source Availability",
    "version": "19.0.1.1.0",
    "category": "Inventory",
    "summary": "Show product availability in the transfer source location on operation lines.",
    "author": "Hosny",
    "license": "LGPL-3",
    "depends": ["stock"],
    "data": [
        "views/stock_picking_views.xml",
    ],
    "assets": {
        "web.assets_backend": [
            "hosny_stock_source_availability/static/src/widgets/live_forecast_widget.js",
        ],
    },
    "installable": True,
    "application": False,
}
