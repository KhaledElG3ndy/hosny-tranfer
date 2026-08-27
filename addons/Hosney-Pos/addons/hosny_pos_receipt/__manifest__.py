{
    'name': 'Hosny POS Receipt - Arabic',
    'version': '19.0.1.0',
    'category': 'Point of Sale',
    'summary': 'Arabic bilingual receipt CSS for Hosny Restaurant',
    'depends': ['point_of_sale', 'pos_restaurant', 'l10n_gcc_pos', 'l10n_sa_pos', 'hosny_pos_controls'],
    'assets': {
        'point_of_sale._assets_pos': [
            'hosny_pos_receipt/static/src/js/order_note_button.js',
            'hosny_pos_receipt/static/src/css/receipt.css',
            'hosny_pos_receipt/static/src/xml/hosny_receipt.xml',
            'hosny_pos_receipt/static/src/xml/order_note_button.xml',
        ],
    },
    'installable': True,
    'license': 'LGPL-3',
}
