{
    "name": "Hosny POS Partial Transfer",
    "version": "19.0.1.0.0",
    "category": "Point of Sale",
    "summary": "Restaurant POS partial table transfer for selected order lines",
    "depends": ["point_of_sale", "pos_restaurant", "hosny_pos_controls"],
    "data": [],
    "assets": {
        "point_of_sale._assets_pos": [
            "hosny_pos_partial_transfer/static/src/js/partial_transfer_button.js",
            "hosny_pos_partial_transfer/static/src/js/partial_transfer_popup.js",
            "hosny_pos_partial_transfer/static/src/js/partial_transfer_pos_store.js",
            "hosny_pos_partial_transfer/static/src/js/partial_transfer_product_screen.js",
            "hosny_pos_partial_transfer/static/src/xml/partial_transfer_button.xml",
            "hosny_pos_partial_transfer/static/src/xml/partial_transfer_popup.xml",
            "hosny_pos_partial_transfer/static/src/scss/partial_transfer.scss",
        ],
    },
    "installable": True,
    "license": "LGPL-3",
}
