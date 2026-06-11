require('dotenv').config();
require('./config'); // validates required env vars — throws early if missing

const app = require('./app');
const { runMigrations } = require('./db/migrate');
const { startEnrichmentJob } = require('./jobs/enrichOrders');
const { port } = require('./config');

async function main() {
  await runMigrations();

  app.listen(port, () => {
    console.log(`Server listening on :${port}`);
    startEnrichmentJob();
  });
}

main().catch((err) => {
  console.error('Fatal startup error:', err.message);
  process.exit(1);
});
