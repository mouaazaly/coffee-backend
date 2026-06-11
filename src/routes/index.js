const { Router } = require('express');
const pool = require('../db/pool');

const ordersRouter = require('./orders');
const menuItemsRouter = require('./menuItems');
const customersRouter = require('./customers');

const router = Router();

router.get('/health', async (req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'ok', uptime: Math.floor(process.uptime()) });
  } catch (err) {
    next(err);
  }
});

router.use('/orders', ordersRouter);
router.use('/menu-items', menuItemsRouter);
router.use('/customers', customersRouter);

module.exports = router;
