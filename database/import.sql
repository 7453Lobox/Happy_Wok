-- Happy Wok · instalación nueva: esquema + datos iniciales. Importar en una base vacía.
CREATE TABLE IF NOT EXISTS app_lock (id INT PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO app_lock VALUES (1);
CREATE TABLE IF NOT EXISTS accounts (id CHAR(36) PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, display_name VARCHAR(60) NULL, password_hash VARCHAR(255) NULL, session_version INT NOT NULL DEFAULT 0, last_sign_in DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS user_roles (user_id CHAR(36) PRIMARY KEY, role ENUM('superadmin','owner','admin','staff','caja','cocina','domiciliario','mesero') NOT NULL, FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS sessions (token_hash CHAR(64) PRIMARY KEY, user_id CHAR(36) NOT NULL, version INT NOT NULL, expires_at DATETIME NOT NULL, FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE, INDEX (expires_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS password_resets (token_hash CHAR(64) PRIMARY KEY, user_id CHAR(36) NOT NULL, expires_at DATETIME NOT NULL, FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS menu_items (id VARCHAR(100) PRIMARY KEY, category_id VARCHAR(80) NOT NULL, name VARCHAR(80) NOT NULL, price INT UNSIGNED NOT NULL, price_large INT UNSIGNED NULL, cost INT UNSIGNED NULL, cost_large INT UNSIGNED NULL, description VARCHAR(400) NULL, tag VARCHAR(30) NULL, serves VARCHAR(30) NULL, img MEDIUMTEXT NULL, visible BOOLEAN NOT NULL DEFAULT TRUE, sold_out BOOLEAN NOT NULL DEFAULT FALSE, deleted BOOLEAN NOT NULL DEFAULT FALSE, is_custom BOOLEAN NOT NULL DEFAULT FALSE, sort INT NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS menu_stock (item_id VARCHAR(100) PRIMARY KEY, sold_out BOOLEAN NOT NULL DEFAULT FALSE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS site_settings (`key` VARCHAR(60) PRIMARY KEY, value MEDIUMTEXT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS orders (
  id CHAR(36) PRIMARY KEY,
  client_token CHAR(36) NOT NULL UNIQUE,
  code VARCHAR(12) NULL UNIQUE,
  customer_name VARCHAR(60) NOT NULL,
  customer_phone VARCHAR(10) NOT NULL,
  delivery ENUM('mesa','domicilio','recoger') NOT NULL,
  table_number VARCHAR(10) NOT NULL DEFAULT '',
  address VARCHAR(140) NOT NULL DEFAULT '',
  payment ENUM('Nequi','Bancolombia','Efectivo') NOT NULL,
  cash_with VARCHAR(12) NOT NULL DEFAULT '',
  notes VARCHAR(200) NOT NULL DEFAULT '',
  status ENUM('pending','confirmed','cancelled') NOT NULL DEFAULT 'pending',
  total INT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  confirmed_at DATETIME(3) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  wa_received_at DATETIME(3) NULL,
  tip INT UNSIGNED NOT NULL DEFAULT 0,
  tip_percent TINYINT UNSIGNED NULL,
  tip_by ENUM('none','client','cashier') NOT NULL DEFAULT 'none',
  kitchen ENUM('none','pending','preparing','done') NOT NULL DEFAULT 'none',
  kitchen_sent_at DATETIME(3) NULL,
  kitchen_started_at DATETIME(3) NULL,
  kitchen_done_at DATETIME(3) NULL,
  courier_id CHAR(36) NULL,
  dispatched_at DATETIME(3) NULL,
  delivered_at DATETIME(3) NULL,
  receipt_id CHAR(36) NULL,
  cancel_reason VARCHAR(160) NOT NULL DEFAULT '',
  privacy_version VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  tab_id CHAR(36) NULL,
  round_no TINYINT UNSIGNED NULL,
  source ENUM('web','mesero') NOT NULL DEFAULT 'web',
  waiter_id CHAR(36) NULL,
  served_at DATETIME(3) NULL,
  comanda_printed_at DATETIME(3) NULL,
  courier_collected_at DATETIME(3) NULL,
  courier_collected_method VARCHAR(20) NULL,
  courier_collected_amount INT UNSIGNED NULL,
  INDEX idx_orders_tab (tab_id),
  INDEX idx_orders_kitchen (kitchen),
  INDEX idx_orders_created (created_at),
  INDEX idx_orders_demo (is_demo),
  INDEX idx_orders_status_created (status,created_at),
  INDEX idx_orders_delivery (delivery)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS order_items (
  id CHAR(36) PRIMARY KEY,
  order_id CHAR(36) NOT NULL,
  item_id VARCHAR(100) NOT NULL,
  category_id VARCHAR(80) NOT NULL,
  name VARCHAR(80) NOT NULL,
  unit_base_price INT UNSIGNED NOT NULL,
  unit_cost INT UNSIGNED NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_addons_total INT UNSIGNED NOT NULL DEFAULT 0,
  line_total INT UNSIGNED NOT NULL,
  addons JSON NOT NULL,
  sauces JSON NOT NULL,
  fries_sauces JSON NOT NULL,
  note VARCHAR(120) NOT NULL DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_order_items_order (order_id),
  INDEX idx_order_items_item (item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Suscripción y pagos independientes: nunca sobrescribir registros existentes.
CREATE TABLE IF NOT EXISTS subscriptions (
  id INT PRIMARY KEY,
  plan ENUM('esencial','pro','multi','ar') NOT NULL DEFAULT 'pro',
  started_at DATE NOT NULL,
  paid_until DATE NOT NULL,
  cycle_end DATE NOT NULL,
  site_mode VARCHAR(10) NOT NULL DEFAULT 'full',
  landing_bonus BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS payments (
  id CHAR(36) PRIMARY KEY,
  reference VARCHAR(80) NOT NULL UNIQUE,
  invoice_no INT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  concept VARCHAR(255) NOT NULL,
  months INT UNSIGNED NOT NULL DEFAULT 1,
  amount INT UNSIGNED NOT NULL,
  method ENUM('wompi','nequi','bancolombia','daviplata','efectivo','transferencia','promocion') NOT NULL,
  status ENUM('pending','paid','failed') NOT NULL DEFAULT 'pending',
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  paid_at DATETIME(3) NULL,
  period_start DATE NULL,
  period_end DATE NULL,
  notify_status VARCHAR(40) NULL, promo_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  INDEX idx_payments_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Caja, comprobantes de caja, cocina y domicilios (Fase 1).
CREATE TABLE IF NOT EXISTS counters (name VARCHAR(30) PRIMARY KEY, value INT UNSIGNED NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS cash_sessions (
  id CHAR(36) PRIMARY KEY,
  opened_by CHAR(36) NOT NULL,
  opened_at DATETIME(3) NOT NULL,
  opening_cash INT UNSIGNED NOT NULL DEFAULT 0,
  closed_by CHAR(36) NULL,
  closed_at DATETIME(3) NULL,
  expected_cash INT NULL,
  counted_cash INT NULL,
  notes VARCHAR(200) NOT NULL DEFAULT '',
  INDEX idx_cash_open (closed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS receipts (
  id CHAR(36) PRIMARY KEY,
  prefix VARCHAR(10) NOT NULL DEFAULT '',
  number INT UNSIGNED NOT NULL,
  order_id CHAR(36) NULL,
  session_id CHAR(36) NULL,
  subtotal INT UNSIGNED NOT NULL,
  tip INT UNSIGNED NOT NULL DEFAULT 0,
  total INT UNSIGNED NOT NULL,
  cashier_id CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  voided_at DATETIME(3) NULL,
  voided_by CHAR(36) NULL,
  void_reason VARCHAR(160) NOT NULL DEFAULT '',
  tab_id CHAR(36) NULL,
  items_json TEXT NULL,
  UNIQUE KEY uq_receipt_number (prefix, number),
  INDEX idx_receipts_tab (tab_id),
  INDEX idx_receipts_session (session_id),
  INDEX idx_receipts_order (order_id),
  INDEX idx_receipts_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS receipt_payments (
  id CHAR(36) PRIMARY KEY,
  receipt_id CHAR(36) NOT NULL,
  method ENUM('efectivo','tarjeta','nequi','bancolombia','daviplata','transferencia') NOT NULL,
  amount INT UNSIGNED NOT NULL,
  reference VARCHAR(40) NOT NULL DEFAULT '',
  cash_received INT UNSIGNED NULL,
  by_courier BOOLEAN NOT NULL DEFAULT FALSE,
  courier_id CHAR(36) NULL,
  settlement_id CHAR(36) NULL,
  FOREIGN KEY (receipt_id) REFERENCES receipts(id) ON DELETE CASCADE,
  INDEX idx_rp_courier (courier_id, settlement_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS table_tabs (
  id CHAR(36) PRIMARY KEY,
  table_number VARCHAR(10) NOT NULL,
  open_key VARCHAR(10) NULL,
  waiter_id CHAR(36) NULL,
  guests TINYINT UNSIGNED NULL,
  extra_tables VARCHAR(60) NOT NULL DEFAULT '',
  status ENUM('open','bill','closed','cancelled','merged') NOT NULL DEFAULT 'open',
  opened_at DATETIME(3) NOT NULL,
  bill_at DATETIME(3) NULL,
  closed_at DATETIME(3) NULL,
  UNIQUE KEY uq_tabs_open (open_key),
  INDEX idx_tabs_status (status, opened_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS kitchen_alerts (
  id CHAR(36) PRIMARY KEY,
  item_id VARCHAR(100) NULL,
  label VARCHAR(120) NOT NULL,
  note VARCHAR(200) NOT NULL DEFAULT '',
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL,
  seen_at DATETIME(3) NULL,
  seen_by CHAR(36) NULL,
  INDEX idx_kitchen_alerts (seen_at, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS einvoices (
  id CHAR(36) PRIMARY KEY,
  receipt_id CHAR(36) NOT NULL,
  reference VARCHAR(40) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'pending',
  payload MEDIUMTEXT NOT NULL,
  environment VARCHAR(12) NOT NULL DEFAULT 'sandbox',
  customer_name VARCHAR(120) NOT NULL DEFAULT '',
  number VARCHAR(30) NULL,
  cufe VARCHAR(120) NULL,
  qr_url VARCHAR(500) NULL,
  public_url VARCHAR(500) NULL,
  last_error VARCHAR(500) NOT NULL DEFAULT '',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_try_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  issued_at DATETIME(3) NULL,
  void_reason VARCHAR(160) NULL,
  credit_status VARCHAR(12) NULL,
  credit_number VARCHAR(30) NULL,
  credit_cufe VARCHAR(120) NULL,
  credit_error VARCHAR(500) NOT NULL DEFAULT '',
  credit_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  credit_at DATETIME(3) NULL,
  UNIQUE KEY uq_einvoices_receipt (receipt_id),
  INDEX idx_einvoices_due (status, next_try_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pricing_log (
  id CHAR(36) PRIMARY KEY,
  changed_by CHAR(36) NOT NULL,
  changed_at DATETIME(3) NOT NULL,
  before_json MEDIUMTEXT NOT NULL,
  after_json MEDIUMTEXT NOT NULL,
  INDEX idx_pricing_log (changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS courier_settlements (
  id CHAR(36) PRIMARY KEY,
  courier_id CHAR(36) NOT NULL,
  session_id CHAR(36) NULL,
  amount INT UNSIGNED NOT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX idx_cs_session (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


SET NAMES utf8mb4;
-- Cuenta SuperAdmin inicial (sin contraseña). Asígnale una con: npm run account
INSERT IGNORE INTO accounts(id,email) VALUES ('ed724bb6-41ea-4f46-a340-2069833d63ac','xatrixdesing@gmail.com');
INSERT IGNORE INTO user_roles VALUES ('ed724bb6-41ea-4f46-a340-2069833d63ac','superadmin');
-- La carta base viene en el código (src/data/menu.ts); la tabla menu_items solo guarda los cambios hechos desde el panel.

-- Suscripción inicial de ejemplo (Plan Pro). Ajusta fechas reales antes de entregar:
-- UPDATE subscriptions SET started_at='AAAA-MM-DD', paid_until='AAAA-MM-DD', cycle_end='AAAA-MM-DD' WHERE id=1;
INSERT IGNORE INTO subscriptions(id,plan,started_at,paid_until,cycle_end) VALUES (1,'pro','2026-12-18','2027-01-18','2027-12-18');
