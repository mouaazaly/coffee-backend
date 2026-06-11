INSERT INTO customers (name, email, phone, loyalty_points) VALUES
  ('Alice Nguyen',  'alice@example.com',  '+1-555-0101', 120),
  ('Ben Okafor',    'ben@example.com',    '+1-555-0102', 45),
  ('Clara Mendez',  'clara@example.com',  '+1-555-0103', 310),
  ('David Park',    'david@example.com',  NULL,          0),
  ('Erin Walsh',    'erin@example.com',   '+1-555-0105', 80);

INSERT INTO menu_items (name, category, description, price_cents, is_available) VALUES
  ('Espresso',     'espresso',  'Single shot, 30ml',                  300,  TRUE),
  ('Americano',    'espresso',  'Espresso + hot water',               400,  TRUE),
  ('Flat White',   'espresso',  'Double ristretto, microfoam',        500,  TRUE),
  ('Cappuccino',   'espresso',  'Equal parts espresso, steam, foam',  500,  TRUE),
  ('Cold Brew',    'filter',    '18-hour cold steep',                 550,  TRUE),
  ('Pour Over',    'filter',    'Single origin, 250ml',               600,  TRUE),
  ('Croissant',    'pastry',    'Butter croissant, baked in-house',   450,  TRUE),
  ('Banana Bread', 'pastry',    'Slice, served warm',                 400,  TRUE),
  ('Matcha Latte', 'specialty', 'Ceremonial grade matcha, oat milk',  600,  TRUE),
  ('Chai Latte',   'specialty', 'Spiced black tea, steamed milk',     550,  TRUE);

INSERT INTO orders (customer_id, status, notes, total_cents) VALUES
  (1, 'completed',   'Extra hot',      1000),
  (2, 'completed',   NULL,             950),
  (3, 'in_progress', 'Oat milk please',1100),
  (1, 'pending',     NULL,             600),
  (4, 'pending',     'No sugar',       850);

INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price_cents, customisation) VALUES
  -- order 1: Flat White + Croissant
  (1, 3, 1, 500, NULL),
  (1, 7, 1, 450, 'warm it up'),
  -- order 2: Americano + Banana Bread
  (2, 2, 1, 400, NULL),
  (2, 8, 1, 400, NULL),
  -- order 3: 2x Matcha Latte
  (3, 9, 2, 550, 'oat milk'),
  -- order 4: Pour Over
  (4, 6, 1, 600, NULL),
  -- order 5: Cappuccino + Banana Bread
  (5, 4, 1, 450, NULL),
  (5, 8, 1, 400, NULL);
