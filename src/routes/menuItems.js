const { Router } = require('express');
const { body, query, param } = require('express-validator');
const pool = require('../db/pool');
const validate = require('../middleware/validate');

const router = Router();

// GET /menu-items
router.get(
  '/',
  [
    query('category').optional().isString().trim(),
    query('available').optional().isBoolean().toBoolean(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const conditions = [];
      const params = [];

      if (req.query.category) {
        params.push(req.query.category);
        conditions.push(`category = $${params.length}`);
      }
      if (req.query.available !== undefined) {
        params.push(req.query.available);
        conditions.push(`is_available = $${params.length}`);
      }

      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT * FROM menu_items ${where} ORDER BY category, name`,
        params
      );

      res.json({ data: rows });
    } catch (err) {
      next(err);
    }
  }
);

// POST /menu-items
router.post(
  '/',
  [
    body('name').isString().trim().notEmpty(),
    body('category').isString().trim().notEmpty(),
    body('description').optional({ nullable: true }).isString().trim(),
    body('price_cents').isInt({ min: 0 }),
    body('is_available').optional().isBoolean(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { name, category, description, price_cents, is_available } = req.body;
      const { rows: [item] } = await pool.query(
        `INSERT INTO menu_items (name, category, description, price_cents, is_available)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [name, category, description || null, price_cents, is_available !== undefined ? is_available : true]
      );
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /menu-items/:id
router.patch(
  '/:id',
  [
    param('id').isInt({ min: 1 }).toInt(),
    body('price_cents').optional().isInt({ min: 0 }),
    body('is_available').optional().isBoolean(),
    body('name').optional().isString().trim().notEmpty(),
    body('description').optional({ nullable: true }).isString().trim(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { rows } = await pool.query('SELECT * FROM menu_items WHERE id = $1', [req.params.id]);
      if (!rows.length) return res.status(404).json({ error: 'Menu item not found' });

      const current = rows[0];
      const name = req.body.name !== undefined ? req.body.name : current.name;
      const description = req.body.description !== undefined ? req.body.description : current.description;
      const price_cents = req.body.price_cents !== undefined ? req.body.price_cents : current.price_cents;
      const is_available = req.body.is_available !== undefined ? req.body.is_available : current.is_available;

      const { rows: [updated] } = await pool.query(
        `UPDATE menu_items SET name=$1, description=$2, price_cents=$3, is_available=$4
         WHERE id=$5 RETURNING *`,
        [name, description, price_cents, is_available, req.params.id]
      );

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
