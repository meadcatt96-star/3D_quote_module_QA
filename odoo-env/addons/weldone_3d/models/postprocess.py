# -*- coding: utf-8 -*-
from odoo import models, fields


class WeldonePostprocess(models.Model):
    _name = 'weldone.postprocess'
    _description = 'Post-Processing Option'
    _order = 'sequence, name'

    sequence = fields.Integer(default=10)
    name = fields.Char(required=True)
    cost = fields.Float(
        'Material Cost (Kč)', default=200.0, required=True,
        help="Extra material cost for this option (sanding supplies, "
             "primer, paint, acetone, etc.) per piece.")
    labor_hours = fields.Float(
        'Extra Labor Hours', default=0.5,
        help="Extra staff time this option adds per piece, on top of "
             "the standard finishing time.")
    active = fields.Boolean(default=True)

    _sql_constraints = [
        ('cost_positive', 'CHECK(cost >= 0)', 'Cost cannot be negative.'),
        ('labor_hours_positive', 'CHECK(labor_hours >= 0)',
         'Labor hours cannot be negative.'),
    ]
