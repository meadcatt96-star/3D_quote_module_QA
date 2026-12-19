# -*- coding: utf-8 -*-
import base64
import logging
import time  # WD-14: used to count submissions per hour

from odoo import http
from odoo.http import request
from odoo.tools import email_normalize  # WD-2: Odoo's own email checker

_logger = logging.getLogger(__name__)

MAX_STL_SIZE_MB = 100
MAX_SUBMITS_PER_HOUR = 5  # WD-14: max submissions from one browser per hour


class WebsiteQuote(http.Controller):

    @http.route('/3d-quote', type='http', auth='public', website=True, sitemap=True)
    def quote_page(self, **kw):
        materials = request.env['weldone.material'].sudo().search([('active', '=', True)])
        postprocess = request.env['weldone.postprocess'].sudo().search([('active', '=', True)])
        return request.render('weldone_3d.quote_form_template', {
            'materials': materials,
            'postprocesses': postprocess,
            'error': kw.get('error'),
        })

    @http.route('/3d-quote/submit', type='http', auth='public', website=True,
                methods=['POST'], csrf=True)
    def quote_submit(self, **post):
        # WD-14: honeypot - people never see this field, bots fill it in
        if post.get('hp_check'):
            return request.redirect('/quote-success?inquiry=1')

        name = (post.get('name') or '').strip()
        email = (post.get('email') or '').strip()

        if not name or not email:
            return request.redirect('/3d-quote?error=missing_fields')

        # WD-2: reject email addresses that are not valid
        if not email_normalize(email):
            return request.redirect('/3d-quote?error=invalid_email')

        # WD-5: quantity must be a whole number of 1 or more
        qty_raw = (post.get('quantity') or '1').strip()
        if not qty_raw.isdigit() or int(qty_raw) < 1:
            return request.redirect('/3d-quote?error=invalid_quantity')
        quantity = int(qty_raw)

        uploaded = request.httprequest.files.get('stl_file')
        stl_data = None
        stl_name = None

        if uploaded and uploaded.filename:
            raw = uploaded.read()
            size_mb = len(raw) / (1024 * 1024)
            if size_mb > MAX_STL_SIZE_MB:
                return request.redirect('/3d-quote?error=file_too_large')
            if not uploaded.filename.lower().endswith('.stl'):
                return request.redirect('/3d-quote?error=wrong_file_type')
            stl_name = uploaded.filename
            stl_data = base64.b64encode(raw).decode('utf-8')

        # WD-14: allow only a few submissions per hour from the same browser
        now = time.time()
        recent = [t for t in request.session.get('weldone_submits', []) if now - t < 3600]
        if len(recent) >= MAX_SUBMITS_PER_HOUR:
            return request.redirect('/3d-quote?error=too_many')
        recent.append(now)
        request.session['weldone_submits'] = recent

        post_ids = [int(x) for x in request.httprequest.form.getlist('postprocess_ids') if x.isdigit()]

        material_id = post.get('material_id')
        material_id = int(material_id) if material_id and material_id.isdigit() else False

        vals = {
            'partner_name': name,
            'email': email,
            'phone': (post.get('phone') or '').strip(),
            'material_id': material_id,
            'color': (post.get('color') or '').strip(),
            'quantity': quantity,
            'description': (post.get('description') or '').strip(),
            'postprocess_ids': [(6, 0, post_ids)] if post_ids else False,
        }

        if stl_data:
            vals['stl_file'] = stl_data
            vals['stl_filename'] = stl_name

        quote = request.env['weldone.quote.request'].sudo().create(vals)

        if stl_data and vals['material_id']:
            try:
                quote.action_analyze_stl()
                quote.action_create_quotation()
                # WD-10: keep the price on the server (in the visitor's session), not in the URL
                request.session['weldone_last_total'] = quote.total_price
                return request.redirect('/quote-success')
            except Exception as e:
                _logger.error("Auto-quote failed for request %s: %s", quote.id, e)
                quote.action_create_crm_lead()
                return request.redirect('/quote-success?inquiry=1&note=calc_failed')
        else:
            quote.action_create_crm_lead()
            return request.redirect('/quote-success?inquiry=1')

    @http.route('/quote-success', type='http', auth='public', website=True, sitemap=False)
    def success_page(self, **kw):
        # WD-10: the price comes from the session, never from the URL
        total = None
        if not kw.get('inquiry'):
            total = request.session.get('weldone_last_total')
        return request.render('weldone_3d.quote_success_template', {
            'total': total,
            'inquiry': kw.get('inquiry'),
            'note': kw.get('note'),
        })
