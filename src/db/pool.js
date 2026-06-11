const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: parseInt(process.env.DB_POOL_SIZE || '10'),
});

pool.on('error', (err) => {
  console.error('Unexpected idle client error:', err.message);
});

module.exports = pool;
