{
    'name': 'WellDone3D Print Quotes',
    'version': '17.0.1.0.2',
    'category': 'Sales',
    'summary': 'Automatic STL-based price quotes for 3D printing orders',
    'description': """
WellDone3D Print Quotes
========================
Adds a public "Get a Quote" page to the website where customers can:
- Upload an STL file to receive an automatic, instant price estimate
  (using WellDone3D's pricing formula), or
- Submit a text description if they have no file, generating a CRM
  lead for manual follow-up.

The full cost breakdown (material, machine time, labor, post-processing,
failure buffer, markup, profit) is stored for staff only. The customer
only ever sees the final total price by email.
    """,
    'author': 'WellDone3D',
    'depends': ['website', 'sale_management', 'crm', 'mail'],
    'data': [
        'security/ir.model.access.csv',
        'data/mail_templates.xml',
        'data/material_data.xml',
        'views/material_views.xml',
        'views/postprocess_views.xml',
        'views/quote_request_views.xml',
        'views/website_form.xml',
    ],
    'installable': True,
    'application': True,
    'license': 'LGPL-3',
}
