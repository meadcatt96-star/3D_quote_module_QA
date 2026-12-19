# -*- coding: utf-8 -*-
import base64
import io
import logging

from odoo import models, fields, api, _
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)

try:
    import trimesh
except ImportError:  # pragma: no cover
    trimesh = None
    _logger.warning(
        "The 'trimesh' Python package is not installed. STL analysis "
        "will not work until it is added to the Odoo image."
    )


class WeldoneQuoteRequest(models.Model):
    _name = 'weldone.quote.request'
    _description = '3D Print Quote Request'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'create_date desc'
    _rec_name = 'partner_name'  # WD-8: show the customer's name instead of "weldone.quote.request,ID"

    # ------------------------------------------------------------------
    # Tunable business constants.
    # These match the formula WellDone3D provided. Adjust here if your
    # real costs change — everything else recalculates automatically.
    # ------------------------------------------------------------------
    MACHINE_RATE = 28.0        # Kč/h: 3 electricity + 15 wear + 10 depreciation
    LABOR_RATE = 400.0         # Kč/h
    PREP_FEE = 150.0           # Kč, flat per order
    FAILURE_RATE = 0.10        # 10% buffer on base cost
    MARKUP = 1.5               # multiplier applied to (base + failure buffer)
    SUPPORT_WASTE_FACTOR = 1.10  # +10% material for supports/waste

    # Rough estimate of how much of an FDM model's solid volume is
    # actually extruded, accounting for typical infill + wall/top/bottom
    # shells. This is a shop-wide average, not per-order — tune it to
    # match your usual default infill setting.
    FDM_EFFECTIVE_VOLUME_FACTOR = 0.35

    # Resin prints are usually printed solid (hollowing to save resin
    # requires manual STL editing most customers won't have done), so
    # weight is based on close to the full solid volume by default.
    RESIN_EFFECTIVE_VOLUME_FACTOR = 0.95

    # FDM average volumetric print speed used for the time estimate.
    FDM_PRINT_SPEED_MM3_PER_S = 50.0

    # Per-piece labor time model: fixed setup + a bit per extra piece.
    LABOR_SETUP_HOURS = 0.5
    LABOR_PER_PIECE_HOURS = 0.25

    MAX_STL_SIZE_MB = 100

    company_id = fields.Many2one('res.company', default=lambda self: self.env.company)

    # --- Contact ---
    partner_name = fields.Char('Name', required=True)
    email = fields.Char('Email', required=True)
    phone = fields.Char('Phone')

    request_type = fields.Selection([
        ('stl_quote', 'STL Auto Quote'),
        ('manual_inquiry', 'Manual Inquiry'),
    ], compute='_compute_request_type', store=True)

    # --- File / Description ---
    stl_file = fields.Binary('STL File', attachment=True)
    stl_filename = fields.Char()
    description = fields.Text('Project Description')

    # --- Specs ---
    material_id = fields.Many2one('weldone.material', string='Material')
    color = fields.Char()
    quantity = fields.Integer('Quantity', default=1, required=True)
    postprocess_ids = fields.Many2many('weldone.postprocess', string='Post-Processing')

    # --- Geometry (computed, but staff can override — see view) ---
    volume_cm3 = fields.Float('Effective Volume (cm³)', readonly=True,
                               help="Estimated volume of material actually "
                                    "used (after infill/hollow allowance), "
                                    "not the raw solid model volume.")
    weight_g = fields.Float('Weight (g)', readonly=True)
    print_time_hours = fields.Float('Print Time (h)', readonly=True)
    is_watertight = fields.Boolean(
        'Model was watertight', readonly=True,
        help="If unchecked, the uploaded STL had holes/gaps. An automatic "
             "repair was attempted, but double-check this quote manually "
             "before invoicing — the volume estimate may be less reliable.")

    # --- Cost Breakdown — STAFF ONLY (enforced via security + view groups) ---
    material_cost = fields.Float(readonly=True)
    machine_cost = fields.Float(readonly=True)
    labor_cost = fields.Float(readonly=True)
    postprocess_cost = fields.Float(readonly=True)
    prep_fee = fields.Float('Preparation Fee', readonly=True, default=150.0)
    failure_buffer = fields.Float('Failure Buffer (10%)', readonly=True)
    subtotal_cost = fields.Float('Base Cost (incl. buffer)', readonly=True,
                                  help="Material + machine + labor + "
                                       "post-processing + prep fee + "
                                       "failure buffer. This is the true "
                                       "cost basis before markup.")
    total_price = fields.Float('Total Price (Client)', readonly=True)
    profit_margin = fields.Float(
        'Profit Margin', readonly=True,
        help="The markup amount only: Total Price minus the full cost "
             "basis (including the failure buffer, which is a cost "
             "reserve, not profit).")

    # --- Links ---
    sale_order_id = fields.Many2one('sale.order', string='Generated Quotation')
    crm_lead_id = fields.Many2one('crm.lead', string='CRM Lead')
    state = fields.Selection([
        ('new', 'New'),
        ('calculated', 'Calculated'),
        ('sent', 'Quote Sent'),
        ('accepted', 'Accepted'),
        ('rejected', 'Rejected'),
        ('converted', 'Converted'),
    ], default='new', tracking=True)

    @api.depends('stl_file', 'material_id') # WD-4: the type also depends on the material
    def _compute_request_type(self):
        for rec in self:
            if rec.stl_file and rec.material_id:  # WD-4: automatic only with a file AND a material
                rec.request_type = 'stl_quote'
            else:
                rec.request_type = 'manual_inquiry'

    # ------------------------------------------------------------------
    # STL analysis
    # ------------------------------------------------------------------
    def action_analyze_stl(self):
        self.ensure_one()
        if trimesh is None:
            raise UserError(_(
                "The STL analysis library is not installed on this Odoo "
                "server. Contact whoever maintains the server — the "
                "custom Docker image needs to include 'trimesh'."))
        if not self.stl_file or not self.material_id:
            raise UserError(_('Upload an STL file and select a material first.'))

        try:
            data = base64.b64decode(self.stl_file)
        except Exception as e:
            raise UserError(_('Could not read the uploaded file: %s') % str(e))

        size_mb = len(data) / (1024 * 1024)
        if size_mb > self.MAX_STL_SIZE_MB:
            raise UserError(_(
                'This STL file is %.1f MB, which is larger than the %s MB '
                'limit. Please contact us directly for very large models.'
            ) % (size_mb, self.MAX_STL_SIZE_MB))

        try:
            mesh = trimesh.load_mesh(io.BytesIO(data), file_type='stl')
        except Exception as e:
            _logger.error("STL parsing failed for %s: %s", self.stl_filename, e)
            raise UserError(_(
                'This STL file could not be read. It may be corrupted or '
                'not a valid STL file. (%s)') % str(e))

        watertight = bool(mesh.is_watertight)
        if not watertight:
            # Attempt a basic automatic repair (fills small simple holes).
            # This does NOT guarantee a perfect mesh — it's a best-effort
            # fix so we can still offer an instant estimate. Staff should
            # sanity-check quotes flagged as "not watertight" before
            # sending an invoice.
            try:
                mesh.fill_holes()
                watertight = bool(mesh.is_watertight)
            except Exception:
                pass

        solid_volume_cm3 = abs(mesh.volume) / 1000.0  # mm3 -> cm3
                # WD-3: a file with no volume is not a real 3D model, so don't price it
        if solid_volume_cm3 <= 0:
            raise UserError(_(
                'The STL file contains no printable volume. It may be empty '
                'or not a 3D model.'))

        is_resin = self.material_id.is_resin
        if is_resin:
            effective_volume = solid_volume_cm3 * self.RESIN_EFFECTIVE_VOLUME_FACTOR
        else:
            effective_volume = solid_volume_cm3 * self.FDM_EFFECTIVE_VOLUME_FACTOR

        weight = effective_volume * self.material_id.density

        if is_resin:
            # Resin/SLA/DLP printers cure one full layer at a time, so
            # time depends on the model's height and layer settings, not
            # on volume. NOTE: this assumes the STL's own Z-axis matches
            # the print orientation, which is a reasonable default but
            # not guaranteed for every uploaded file — spot-check unusual
            # shapes before invoicing.
            height_mm = float(mesh.bounding_box.extents[2])
            layer_h = self.material_id.layer_height_mm or 0.05
            num_layers = height_mm / layer_h
            seconds = num_layers * (self.material_id.seconds_per_layer or 10.0)
            hours = max(seconds / 3600.0, 0.25)
        else:
            # FDM: base the time on the SAME effective (infill-adjusted)
            # volume used for weight — not the raw solid volume — since
            # that's what the printer actually extrudes.
            effective_volume_mm3 = effective_volume * 1000.0
            seconds = effective_volume_mm3 / self.FDM_PRINT_SPEED_MM3_PER_S
            hours = max(seconds / 3600.0, 0.3)

        self.volume_cm3 = round(effective_volume, 2)
        self.weight_g = round(weight, 2)
        self.print_time_hours = round(hours, 2)
        self.is_watertight = watertight

        if not watertight:
            self.message_post(body=_(
                "⚠️ The uploaded STL was not perfectly watertight (had "
                "holes/gaps). An automatic repair was attempted, but "
                "please double-check the volume/weight estimate before "
                "invoicing this order."))

        self._calculate_pricing()
        self.state = 'calculated'

    def _calculate_pricing(self):
        self.ensure_one()
        qty = max(self.quantity, 1)

        # Material: weight × cost/gram × (1 + 10% support/waste), × qty
        mat = self.weight_g * self.material_id.cost_per_gram * self.SUPPORT_WASTE_FACTOR * qty

        # Machine time (sequential-print assumption — see note below)
        mach = self.print_time_hours * self.MACHINE_RATE * qty

        # Labor: fixed setup + a bit per extra piece + any post-process labor
        labor_h = self.LABOR_SETUP_HOURS + (self.LABOR_PER_PIECE_HOURS * qty)
        if self.postprocess_ids:
            labor_h += sum(pp.labor_hours for pp in self.postprocess_ids) * qty
        labor = labor_h * self.LABOR_RATE

        # Post-processing materials
        post = sum(pp.cost for pp in self.postprocess_ids) * qty if self.postprocess_ids else 0.0

        base = mat + mach + labor + post + self.PREP_FEE
        fail = base * self.FAILURE_RATE
        total = (base + fail) * self.MARKUP
        # Profit = markup only. The failure buffer is a cost reserve
        # (for reprints/calibration), not profit, so it is excluded here.
        profit = total - (base + fail)

        self.material_cost = round(mat, 2)
        self.machine_cost = round(mach, 2)
        self.labor_cost = round(labor, 2)
        self.postprocess_cost = round(post, 2)
        self.prep_fee = self.PREP_FEE
        self.failure_buffer = round(fail, 2)
        self.subtotal_cost = round(base + fail, 2)
        self.total_price = round(total, 2)
        self.profit_margin = round(profit, 2)

        if qty > 1:
            self.message_post(body=_(
                "Note: machine time was multiplied by quantity (%s), "
                "assuming pieces print one after another. If several "
                "pieces fit on the print bed together in one job, "
                "consider manually reducing the print time before "
                "sending the final invoice.") % qty)

    def action_recalculate_pricing(self):
        """Lets staff manually adjust weight/print time/quantity/options
        and recompute the price without re-parsing the STL file."""
        for rec in self:
            if not rec.material_id:
                raise UserError(_('Select a material first.'))
            rec._calculate_pricing()
            if rec.state == 'new':
                rec.state = 'calculated'

    # ------------------------------------------------------------------
    # Conversion to Sales / CRM
    # ------------------------------------------------------------------
    def action_create_quotation(self):
        self.ensure_one()
        if self.sale_order_id:
            raise UserError(_('A quotation already exists for this request.'))

        partner = self.env['res.partner'].search([('email', '=', self.email)], limit=1)
        if not partner:
            partner = self.env['res.partner'].create({
                'name': self.partner_name,
                'email': self.email,
                'phone': self.phone,
            })

        product = self.env['product.product'].search(
            [('default_code', '=', '3DPRINT')], limit=1)
        if not product:
            product = self.env['product.product'].create({
                'name': '3D Tisk na zakázku',
                'default_code': '3DPRINT',
                'type': 'service',
                'list_price': 0.0,
            })

        order = self.env['sale.order'].create({
            'partner_id': partner.id,
            'origin': 'Web: %s' % (self.stl_filename or ''),
            'order_line': [(0, 0, {
                'product_id': product.id,
                'name': '3D Tisk: %s (%s, %s ks, ~%s h)' % (
                    self.stl_filename or 'Model',
                    self.material_id.name,
                    self.quantity,
                    self.print_time_hours,
                ),
                'product_uom_qty': 1,
                'price_unit': self.total_price,
            })],
        })

        # Attach the STL to the order so staff can actually download and
        # print it — this was missing in the earlier version.
        if self.stl_file:
            self.env['ir.attachment'].create({
                'name': self.stl_filename or 'model.stl',
                'type': 'binary',
                'datas': self.stl_file,
                'res_model': 'sale.order',
                'res_id': order.id,
            })

        self.sale_order_id = order.id
        self.state = 'converted'

        template = self.env.ref('weldone_3d.mail_template_quote_ready', raise_if_not_found=False)
        if template:
            template.send_mail(self.id, force_send=True)

    def action_create_crm_lead(self):
        self.ensure_one()
        lead = self.env['crm.lead'].create({
            'name': '3D Tisk poptávka: %s' % self.partner_name,
            'contact_name': self.partner_name,
            'email_from': self.email,
            'phone': self.phone,
            'description': self.description,
            'type': 'lead',
        })
        self.crm_lead_id = lead.id

        template = self.env.ref('weldone_3d.mail_template_inquiry_confirm', raise_if_not_found=False)
        if template:
            template.send_mail(self.id, force_send=True)
