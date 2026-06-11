-- Track which migrations have been applied
CREATE TABLE IF NOT EXISTS schema_migrations (
  filename   TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Customers
CREATE TABLE customers (
  id             SERIAL PRIMARY KEY,
  name           VARCHAR(120) NOT NULL,
  email          VARCHAR(254) UNIQUE NOT NULL,
  phone          VARCHAR(30),
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_customers_email ON customers (email);

-- Menu items
CREATE TABLE menu_items (
  id           SERIAL PRIMARY KEY,
  name         VARCHAR(120) NOT NULL,
  category     VARCHAR(60) NOT NULL,
  description  TEXT,
  price_cents  INTEGER NOT NULL CHECK (price_cents >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_menu_items_category  ON menu_items (category);
CREATE INDEX idx_menu_items_available ON menu_items (is_available);

-- Orders
CREATE TABLE orders (
  id              SERIAL PRIMARY KEY,
  customer_id     INTEGER REFERENCES customers (id) ON DELETE SET NULL,
  status          VARCHAR(30) NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','in_progress','ready','completed','cancelled')),
  notes           TEXT,
  total_cents     INTEGER NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  enrichment_note TEXT,
  priority_score  SMALLINT CHECK (priority_score BETWEEN 1 AND 10),
  enriched_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_orders_status     ON orders (status);
CREATE INDEX idx_orders_customer   ON orders (customer_id);
CREATE INDEX idx_orders_created_at ON orders (created_at DESC);
-- Partial index so the enrichment job finds unenriched rows fast
CREATE INDEX idx_orders_unenriched ON orders (created_at DESC)
  WHERE enrichment_note IS NULL AND status <> 'cancelled';

-- Order line items
CREATE TABLE order_items (
  id               SERIAL PRIMARY KEY,
  order_id         INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  menu_item_id     INTEGER NOT NULL REFERENCES menu_items (id) ON DELETE RESTRICT,
  quantity         SMALLINT NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  customisation    TEXT,
  subtotal_cents   INTEGER GENERATED ALWAYS AS (quantity * unit_price_cents) STORED
);

CREATE INDEX idx_order_items_order ON order_items (order_id);

-- Auto-update orders.updated_at on any row change
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
