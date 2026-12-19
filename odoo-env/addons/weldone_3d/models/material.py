# -*- coding: utf-8 -*-
from odoo import models, fields


class WeldoneMaterial(models.Model):
    _name = 'weldone.material'
    _description = '3D Print Material'
    _order = 'sequence, name'

    sequence = fields.Integer(default=10)
    name = fields.Char(required=True)
    cost_per_gram = fields.Float(
        'Cost per gram (Kč)', required=True, default=0.5,
        help="Raw material cost per gram, before the 10% support/waste "
             "allowance which is applied automatically during pricing.")
    density = fields.Float(
        'Density (g/cm³)', default=1.24, required=True,
        help="Used to convert the STL model's volume into an estimated "
             "print weight. See product datasheet for accurate values.")

    # --- Process type: FDM (filament) vs resin (SLA/DLP/LCD) ---
    # These two processes need different print-time estimation logic,
    # since resin printers cure a full layer at a time regardless of the
    # cross-sectional area, while FDM machines extrude material by volume.
    is_resin = fields.Boolean(
        'Resin (SLA/DLP/LCD) material', default=False,
        help="Enable for resin materials. Changes how print time is "
             "estimated: resin uses layer count × time per layer instead "
             "of a volumetric extrusion-speed estimate.")
    layer_height_mm = fields.Float(
        'Layer Height (mm)', default=0.05,
        help="Only used for resin materials, to estimate total layer "
             "count from the model's height.")
    seconds_per_layer = fields.Float(
        'Cure + Lift Time per Layer (s)', default=10.0,
        help="Only used for resin materials: approximate time to expose "
             "and lift each layer on your printer.")

    color = fields.Char(help="Default/example color shown to customers; "
                              "actual color is a free-text field on the "
                              "quote request.")
    active = fields.Boolean(default=True)

    _sql_constraints = [
        ('cost_per_gram_positive', 'CHECK(cost_per_gram >= 0)',
         'Cost per gram cannot be negative.'),
        ('density_positive', 'CHECK(density > 0)',
         'Density must be greater than zero.'),
    ]
