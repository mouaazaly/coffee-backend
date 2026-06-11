# Coffee Shop Backend

A scalable REST API for a coffee shop SMB. Built with Node.js, Express, PostgreSQL, and Docker. Includes a background job that uses the Groq API to enrich new orders with a barista note and priority score.

## Stack

- **Runtime:** Node.js 22
- **Framework:** Express 4
- **Database:** PostgreSQL 16 (via `pg` Pool — no ORM)
- **Containerization:** Docker + Docker Compose
- **AI enrichment:** Groq API (`llama-3.1-8b-instant`)
- **Validation:** `express-validator`

## Quick Start

### Prerequisites

- Docker & Docker Compose
- A [Groq API key](https://console.groq.com) (free tier works)

### 1. Configure environment

```bash
cp .env.example .env
```

Open `.env` and set your `GROQ_API_KEY`. All other defaults work out of the box.

### 2. Start the stack

```bash
docker compose up --build
```

Docker Compose starts Postgres first (waits for `pg_isready`), then the app. On first run, migrations and seed data run automatically. You should see:

```
app  | Running migration: 001_create_tables.sql
app  | Running migration: 002_seed_data.sql
app  | Migrations up to date.
app  | Server listening on :3000
app  | Enrichment job started (interval: 30s)
```

### 3. Verify

```bash
curl http://localhost:3000/health
# {"status":"ok","db":"ok","uptime":5}
```

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | yes | `3000` | HTTP port |
| `DATABASE_URL` | yes | — | Postgres connection string |
| `GROQ_API_KEY` | yes | — | Groq API key |
| `POSTGRES_DB` | yes | `coffeedb` | Postgres database name |
| `POSTGRES_USER` | yes | `coffeeuser` | Postgres user |
| `POSTGRES_PASSWORD` | yes | `changeme` | Postgres password |
| `DB_POOL_SIZE` | no | `10` | pg connection pool size |
| `GROQ_MODEL` | no | `llama-3.1-8b-instant` | Groq model ID |
| `GROQ_ENRICH_INTERVAL_SECONDS` | no | `30` | Job polling interval |

`.env` is gitignored. Never commit secrets.

## API Reference

All responses use `Content-Type: application/json`. Errors have the shape `{ "error": "...", "details": [...] }`.

### Health

| Method | Path | Description |
|---|---|---|
| GET | `/health` | DB connectivity + uptime check |

### Orders

| Method | Path | Description |
|---|---|---|
| GET | `/orders` | Paginated list |
| GET | `/orders/:id` | Single order with items + customer |
| POST | `/orders` | Create a new order |
| PATCH | `/orders/:id/status` | Update order status |

**GET /orders** query params: `page`, `limit` (max 100), `status`, `customer_id`, `from` (ISO date), `to` (ISO date)

**POST /orders** body:
```json
{
  "customer_id": 1,
  "notes": "Extra hot",
  "items": [
    { "menu_item_id": 3, "quantity": 1, "customisation": "oat milk" },
    { "menu_item_id": 7, "quantity": 2 }
  ]
}
```

**PATCH /orders/:id/status** body:
```json
{ "status": "in_progress" }
```
Valid statuses: `pending` → `in_progress` → `ready` → `completed` / `cancelled`. `completed` and `cancelled` are terminal — returns `409` if you try to update them.

### Menu Items

| Method | Path | Description |
|---|---|---|
| GET | `/menu-items` | List items; filter by `category`, `available` |
| POST | `/menu-items` | Create an item |
| PATCH | `/menu-items/:id` | Update price, availability, or name |

### Customers

| Method | Path | Description |
|---|---|---|
| GET | `/customers` | Paginated list |
| GET | `/customers/:id` | Detail + last 10 orders |
| POST | `/customers` | Create a customer |
| PATCH | `/customers/:id/loyalty` | Add/deduct loyalty points (`delta` field) |

## Background Enrichment Job

Every 30 seconds (configurable), the job queries for unenriched orders created in the last 24 hours and sends each order's items to Groq. The response is written back to the `orders` table:

- `enrichment_note` — a 1–2 sentence barista tip
- `priority_score` — integer 1–10
- `enriched_at` — timestamp

The job runs in-process after the HTTP server starts. Errors are logged but never crash the server.

## Architecture

```
src/
├── index.js          # entry: dotenv → config validate → migrate → listen → start job
├── app.js            # express app factory (testable, no listen)
├── config.js         # required env var validation + exports
├── db/
│   ├── pool.js       # single pg.Pool instance
│   └── migrate.js    # idempotent SQL migration runner with retry loop
├── routes/
│   ├── index.js      # mounts routers + /health
│   ├── orders.js
│   ├── menuItems.js
│   └── customers.js
├── middleware/
│   ├── errorHandler.js
│   └── validate.js
└── jobs/
    └── enrichOrders.js
migrations/
├── 001_create_tables.sql   # schema + indexes + trigger
└── 002_seed_data.sql       # 5 customers, 10 menu items, 5 orders
```

**Key design choices:**
- Raw SQL over an ORM — simpler, faster to debug, no magic
- `setInterval` background job — no Redis/BullMQ needed for a single enrichment job
- Migrations are idempotent — safe to restart the container at any time
- `depends_on: service_healthy` in compose + retry loop in `migrate.js` — two layers of startup safety

## Development (without Docker)

```bash
# Run Postgres only
docker compose up db -d

# Set DATABASE_URL to point at localhost
export DATABASE_URL=postgresql://coffeeuser:changeme@localhost:5432/coffeedb

npm install
npm run dev
```

## Tear Down

```bash
docker compose down        # stop containers, keep volume
docker compose down -v     # stop containers AND delete DB volume (fresh start)
```
