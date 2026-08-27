{
    "name": "Hosny Stock Branch Location Domain",
    "version": "19.0.1.8.1",
    "category": "Inventory",
    "summary": "Restrict receipt destination locations to the current warehouse branch.",
    "author": "Hosny",
    "license": "LGPL-3",
    "depends": ["stock", "purchase_stock", "hosny_purchase_requisition_name"],
    "data": [
        "views/stock_picking_views.xml",
    ],
    "installable": True,
    "application": False,
}
