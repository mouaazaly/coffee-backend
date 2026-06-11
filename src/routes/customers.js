const { Router } = require('express');
const { body, query, param } = require('express-validator');
const pool = require('../db/pool');
const validate = require('../middleware/validate');

const router = Router();

// GET /customers
router.get(
  '/',
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const page = req.query.page || 1;
      const limit = req.query.limit || 20;
      const offset = (page - 1) * limit;

      const countResult = await pool.query('SELECT COUNT(*) FROM customers');
      const total = parseInt(countResult.rows[0].count);

      const { rows } = await pool.query(
        'SELECT * FROM customers ORDER BY created_at DESC LIMIT $1 OFFSET $2',
        [limit, offset]
      );

      res.json({
        data: rows,
        pagination: { page, limit, total, total_pages: Math.ceil(total / limit) },
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /customers
router.post(
  '/',
  [
    body('name').isString().trim().notEmpty(),
    body('email').isEmail().normalizeEmail(),
    body('phone').optional({ nullable: true }).isString().trim(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { name, email, phone } = req.body;
      const { rows: [customer] } = await pool.query(
        'INSERT INTO customers (name, email, phone) VALUES ($1, $2, $3) RETURNING *',
        [name, email, phone || null]
      );
      res.status(201).json(customer);
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Email already in use' });
      }
      next(err);
    }
  }
);

// GET /customers/:id
router.get(
  '/:id',
  [param('id').isInt({ min: 1 }).toInt()],
  validate,
  async (req, res, next) => {
    try {
      const { rows } = await pool.query('SELECT * FROM customers WHERE id = $1', [req.params.id]);
      if (!rows.length) return res.status(404).json({ error: 'Customer not found' });

      const { rows: orders } = await pool.query(
        'SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 10',
        [req.params.id]
      );

      res.json({ ...rows[0], recent_orders: orders });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /customers/:id/loyalty
router.patch(
  '/:id/loyalty',
  [
    param('id').isInt({ min: 1 }).toInt(),
    body('delta').isInt().withMessage('delta must be an integer (positive to add, negative to deduct)'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { rows } = await pool.query(
        `UPDATE customers
         SET loyalty_points = GREATEST(0, loyalty_points + $1)
         WHERE id = $2
         RETURNING *`,
        [req.body.delta, req.params.id]
      );
      if (!rows.length) return res.status(404).json({ error: 'Customer not found' });
      res.json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
