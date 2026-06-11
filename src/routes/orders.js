const { Router } = require('express');
const { body, query, param } = require('express-validator');
const pool = require('../db/pool');
const validate = require('../middleware/validate');

const router = Router();

const VALID_STATUSES = ['pending', 'in_progress', 'ready', 'completed', 'cancelled'];
const TERMINAL_STATUSES = new Set(['completed', 'cancelled']);

// GET /orders
router.get(
  '/',
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('status').optional().isIn(VALID_STATUSES),
    query('customer_id').optional().isInt({ min: 1 }).toInt(),
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const page = req.query.page || 1;
      const limit = req.query.limit || 20;
      const offset = (page - 1) * limit;

      const conditions = [];
      const params = [];

      if (req.query.status) {
        params.push(req.query.status);
        conditions.push(`status = $${params.length}`);
      }
      if (req.query.customer_id) {
        params.push(req.query.customer_id);
        conditions.push(`customer_id = $${params.length}`);
      }
      if (req.query.from) {
        params.push(req.query.from);
        conditions.push(`created_at >= $${params.length}`);
      }
      if (req.query.to) {
        params.push(req.query.to);
        conditions.push(`created_at <= $${params.length}`);
      }

      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

      const countResult = await pool.query(
        `SELECT COUNT(*) FROM orders ${where}`,
        params
      );
      const total = parseInt(countResult.rows[0].count);

      params.push(limit, offset);
      const { rows } = await pool.query(
        `SELECT * FROM orders ${where}
         ORDER BY created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );

      res.json({
        data: rows,
        pagination: {
          page,
          limit,
          total,
          total_pages: Math.ceil(total / limit),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /orders/:id
router.get(
  '/:id',
  [param('id').isInt({ min: 1 }).toInt()],
  validate,
  async (req, res, next) => {
    try {
      const { rows: orderRows } = await pool.query(
        `SELECT o.*,
                json_build_object('id', c.id, 'name', c.name, 'email', c.email) AS customer
         FROM orders o
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE o.id = $1`,
        [req.params.id]
      );

      if (!orderRows.length) {
        return res.status(404).json({ error: 'Order not found' });
      }

      const { rows: items } = await pool.query(
        `SELECT oi.*, m.name AS menu_item_name
         FROM order_items oi
         JOIN menu_items m ON m.id = oi.menu_item_id
         WHERE oi.order_id = $1
         ORDER BY oi.id`,
        [req.params.id]
      );

      res.json({ ...orderRows[0], items });
    } catch (err) {
      next(err);
    }
  }
);

// POST /orders
router.post(
  '/',
  [
    body('customer_id').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
    body('notes').optional({ nullable: true }).isString().trim(),
    body('items').isArray({ min: 1 }).withMessage('items must be a non-empty array'),
    body('items.*.menu_item_id').isInt({ min: 1 }).toInt(),
    body('items.*.quantity').isInt({ min: 1 }).toInt(),
    body('items.*.customisation').optional({ nullable: true }).isString().trim(),
  ],
  validate,
  async (req, res, next) => {
    const client = await pool.connect();
    try {
      const { customer_id, notes, items } = req.body;

      // Validate all menu items exist and are available
      const menuItemIds = items.map((i) => i.menu_item_id);
      const { rows: menuItems } = await client.query(
        'SELECT id, price_cents FROM menu_items WHERE id = ANY($1) AND is_available = TRUE',
        [menuItemIds]
      );

      if (menuItems.length !== new Set(menuItemIds).size) {
        return res.status(422).json({
          error: 'One or more menu items are invalid or unavailable',
        });
      }

      const priceMap = Object.fromEntries(menuItems.map((m) => [m.id, m.price_cents]));

      await client.query('BEGIN');

      const { rows: [order] } = await client.query(
        `INSERT INTO orders (customer_id, notes) VALUES ($1, $2) RETURNING *`,
        [customer_id || null, notes || null]
      );

      // Bulk insert via unnest
      const orderIds = items.map(() => order.id);
      const itemMenuIds = items.map((i) => i.menu_item_id);
      const quantities = items.map((i) => i.quantity);
      const unitPrices = items.map((i) => priceMap[i.menu_item_id]);
      const customisations = items.map((i) => i.customisation || null);

      const { rows: insertedItems } = await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price_cents, customisation)
         SELECT * FROM unnest(
           $1::int[], $2::int[], $3::smallint[], $4::int[], $5::text[]
         )
         RETURNING *`,
        [orderIds, itemMenuIds, quantities, unitPrices, customisations]
      );

      const { rows: [updated] } = await client.query(
        `UPDATE orders
         SET total_cents = (
           SELECT COALESCE(SUM(subtotal_cents), 0) FROM order_items WHERE order_id = $1
         )
         WHERE id = $1
         RETURNING *`,
        [order.id]
      );

      await client.query('COMMIT');

      res.status(201).json({ ...updated, items: insertedItems });
    } catch (err) {
      await client.query('ROLLBACK');
      next(err);
    } finally {
      client.release();
    }
  }
);

// PATCH /orders/:id/status
router.patch(
  '/:id/status',
  [
    param('id').isInt({ min: 1 }).toInt(),
    body('status').isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { rows } = await pool.query('SELECT status FROM orders WHERE id = $1', [req.params.id]);

      if (!rows.length) {
        return res.status(404).json({ error: 'Order not found' });
      }

      if (TERMINAL_STATUSES.has(rows[0].status)) {
        return res.status(409).json({
          error: `Cannot update a ${rows[0].status} order`,
        });
      }

      const { rows: [updated] } = await pool.query(
        `UPDATE orders SET status = $1 WHERE id = $2 RETURNING *`,
        [req.body.status, req.params.id]
      );

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
