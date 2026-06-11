# Coffee Shop Backend

A scalable backend for a coffee shop SMB with PostgreSQL, Docker, and AI-powered order enrichment.

## Architecture
- **Node.js + Express** — REST API
- **PostgreSQL** — managed database with customers, orders, menu_items tables
- **Docker** — containerized with docker-compose
- **Background job** — enriches orders with Groq AI every 30s

## How to run
1. Copy `.env.example` to `.env` and add your `GROQ_API_KEY`
2. Run `docker compose up --build`
3. API available at `http://localhost:3000`

## Endpoints
- `GET /health` — health check
- `GET /orders` — list orders
- `POST /orders` — create order
- `PATCH /orders/:id/status` — update order status
- `GET /customers` — list customers
- `GET /menu-items` — list menu items
