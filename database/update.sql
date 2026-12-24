-- Happy Wok · actualización de una instalación existente. Conserva cuentas, carta, pedidos, fotos y pagos.
-- Se puede ejecutar más de una vez.
SET NAMES utf8mb4;

SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'menu_items' AND COLUMN_NAME = 'price_large');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE menu_items ADD COLUMN price_large INT UNSIGNED NULL AFTER price', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;

SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'menu_items' AND COLUMN_NAME = 'cost_large');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE menu_items ADD COLUMN cost_large INT UNSIGNED NULL AFTER cost', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;

-- v2: marca de pedidos de prueba (datos de demostración del Dashboard).
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'is_demo');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT FALSE, ADD INDEX idx_orders_demo (is_demo)', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;

-- v2: modalidad del sitio (Menú + Landing, solo menú o solo landing) y landing de regalo.
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscriptions' AND COLUMN_NAME = 'site_mode');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE subscriptions ADD COLUMN site_mode VARCHAR(10) NOT NULL DEFAULT ''full'' AFTER cycle_end', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscriptions' AND COLUMN_NAME = 'landing_bonus');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE subscriptions ADD COLUMN landing_bonus BOOLEAN NOT NULL DEFAULT FALSE AFTER site_mode', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;

-- v3 · Fase 1: Caja, comprobantes de caja, cocina, domicilios y propina.
-- Incluye 'mesero' (v4): si no, volver a ejecutar este archivo con cuentas de mesero falla aquí y no aplica lo que sigue.
ALTER TABLE user_roles MODIFY role ENUM('superadmin','owner','admin','staff','caja','cocina','domiciliario','mesero') NOT NULL;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'code');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN code VARCHAR(12) NULL AFTER client_token, ADD UNIQUE KEY uq_orders_code (code)', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'wa_received_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN wa_received_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'tip');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN tip INT UNSIGNED NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'tip_percent');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN tip_percent TINYINT UNSIGNED NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'tip_by');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN tip_by ENUM(''none'',''client'',''cashier'') NOT NULL DEFAULT ''none''', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'kitchen');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN kitchen ENUM(''none'',''pending'',''preparing'',''done'') NOT NULL DEFAULT ''none'', ADD INDEX idx_orders_kitchen (kitchen)', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'kitchen_sent_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN kitchen_sent_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'kitchen_started_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN kitchen_started_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'kitchen_done_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN kitchen_done_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'courier_id');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN courier_id CHAR(36) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'dispatched_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN dispatched_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'delivered_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN delivered_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'receipt_id');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN receipt_id CHAR(36) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'cancel_reason');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN cancel_reason VARCHAR(160) NOT NULL DEFAULT ''''', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;
CREATE TABLE IF NOT EXISTS counters (name VARCHAR(30) PRIMARY KEY, value INT UNSIGNED NOT NULL DEFAULT 0) ENGINE=InnoDB;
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
  UNIQUE KEY uq_receipt_number (prefix, number),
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
CREATE TABLE IF NOT EXISTS courier_settlements (
  id CHAR(36) PRIMARY KEY,
  courier_id CHAR(36) NOT NULL,
  session_id CHAR(36) NULL,
  amount INT UNSIGNED NOT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX idx_cs_session (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receipt_payments' AND COLUMN_NAME = 'by_courier');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE receipt_payments ADD COLUMN by_courier BOOLEAN NOT NULL DEFAULT FALSE AFTER cash_received', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql;
EXECUTE hw_statement;
DEALLOCATE PREPARE hw_statement;

-- Las tablas de caja usan la misma collation que las tablas existentes (por ejemplo utf8mb4_uca1400_ai_ci en MariaDB 11),
-- para que los cruces entre pedidos, comprobantes y cuentas funcionen. La llave entre pagos y comprobantes se quita y se
-- vuelve a crear porque MariaDB no deja cambiar la collation de columnas con llave foránea.
SET @hw_coll := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'id');
SET @hw_now := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receipts' AND COLUMN_NAME = 'id');
SET @hw_fix := (@hw_coll IS NOT NULL AND @hw_now IS NOT NULL AND @hw_coll <> @hw_now);
SET @hw_fk := (SELECT CONSTRAINT_NAME FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'receipt_payments' AND REFERENCED_TABLE_NAME = 'receipts' LIMIT 1);
SET @hw_sql := IF(@hw_fix AND @hw_fk IS NOT NULL, CONCAT('ALTER TABLE receipt_payments DROP FOREIGN KEY `', @hw_fk, '`'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_sql := IF(@hw_fix, CONCAT('ALTER TABLE receipts CONVERT TO CHARACTER SET utf8mb4 COLLATE ', @hw_coll), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_sql := IF(@hw_fix, CONCAT('ALTER TABLE receipt_payments CONVERT TO CHARACTER SET utf8mb4 COLLATE ', @hw_coll), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_sql := IF(@hw_fix, CONCAT('ALTER TABLE cash_sessions CONVERT TO CHARACTER SET utf8mb4 COLLATE ', @hw_coll), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_sql := IF(@hw_fix, CONCAT('ALTER TABLE courier_settlements CONVERT TO CHARACTER SET utf8mb4 COLLATE ', @hw_coll), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_sql := IF(@hw_fix, CONCAT('ALTER TABLE counters CONVERT TO CHARACTER SET utf8mb4 COLLATE ', @hw_coll), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_has_fk := (SELECT COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'receipt_payments' AND REFERENCED_TABLE_NAME = 'receipts');
SET @hw_sql := IF(@hw_has_fk = 0, 'ALTER TABLE receipt_payments ADD CONSTRAINT fk_rp_receipt FOREIGN KEY (receipt_id) REFERENCES receipts(id) ON DELETE CASCADE', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- Columnas que guardan una cuenta (domiciliario, cajera, quién abrió la caja): misma collation que accounts.id,
-- porque en algunas bases las cuentas y los pedidos quedaron con collations distintas.
SET @hw_acc := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'accounts' AND COLUMN_NAME = 'id');
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'courier_id');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE orders MODIFY courier_id CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receipts' AND COLUMN_NAME = 'cashier_id');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE receipts MODIFY cashier_id CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NOT NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receipts' AND COLUMN_NAME = 'voided_by');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE receipts MODIFY voided_by CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receipt_payments' AND COLUMN_NAME = 'courier_id');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE receipt_payments MODIFY courier_id CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cash_sessions' AND COLUMN_NAME = 'opened_by');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE cash_sessions MODIFY opened_by CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NOT NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cash_sessions' AND COLUMN_NAME = 'closed_by');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE cash_sessions MODIFY closed_by CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courier_settlements' AND COLUMN_NAME = 'courier_id');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE courier_settlements MODIFY courier_id CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NOT NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courier_settlements' AND COLUMN_NAME = 'created_by');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE courier_settlements MODIFY created_by CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NOT NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- v4 · Fase 2: Mesero (cuentas de mesa, rondas, dividir la cuenta). Todo queda inactivo hasta activar el módulo.
ALTER TABLE user_roles MODIFY role ENUM('superadmin','owner','admin','staff','caja','cocina','domiciliario','mesero') NOT NULL;
CREATE TABLE IF NOT EXISTS table_tabs (
  id CHAR(36) PRIMARY KEY,
  table_number VARCHAR(10) NOT NULL,
  open_key VARCHAR(10) NULL,
  waiter_id CHAR(36) NULL,
  guests TINYINT UNSIGNED NULL,
  status ENUM('open','bill','closed','cancelled','merged') NOT NULL DEFAULT 'open',
  opened_at DATETIME(3) NOT NULL,
  bill_at DATETIME(3) NULL,
  closed_at DATETIME(3) NULL,
  UNIQUE KEY uq_tabs_open (open_key),
  INDEX idx_tabs_status (status, opened_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'tab_id');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN tab_id CHAR(36) NULL, ADD INDEX idx_orders_tab (tab_id)', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'round_no');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN round_no TINYINT UNSIGNED NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'source');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN source ENUM(''web'',''mesero'') NOT NULL DEFAULT ''web''', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'waiter_id');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN waiter_id CHAR(36) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'served_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN served_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'comanda_printed_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN comanda_printed_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receipts' AND COLUMN_NAME = 'tab_id');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE receipts ADD COLUMN tab_id CHAR(36) NULL, ADD INDEX idx_receipts_tab (tab_id)', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receipts' AND COLUMN_NAME = 'items_json');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE receipts ADD COLUMN items_json TEXT NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- Collations de Mesero: table_tabs igual que orders; las columnas que guardan una cuenta (mesero) igual que accounts.id.
SET @hw_coll := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'id');
SET @hw_now := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'table_tabs' AND COLUMN_NAME = 'id');
SET @hw_sql := IF(@hw_coll IS NOT NULL AND @hw_now IS NOT NULL AND @hw_coll <> @hw_now, CONCAT('ALTER TABLE table_tabs CONVERT TO CHARACTER SET utf8mb4 COLLATE ', @hw_coll), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_acc := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'accounts' AND COLUMN_NAME = 'id');
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'table_tabs' AND COLUMN_NAME = 'waiter_id');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE table_tabs MODIFY waiter_id CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'waiter_id');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE orders MODIFY waiter_id CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- v4.2 · Nombre de cada cuenta, cobro del domiciliario, mesas unidas y alertas de cocina.
-- Cada columna de texto declara la collation de su tabla; las que guardan una cuenta usan la de accounts.id.
SET @hw_c := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'accounts' AND COLUMN_NAME = 'email');
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'accounts' AND COLUMN_NAME = 'display_name');
SET @hw_sql := IF(@hw_exists = 0, CONCAT('ALTER TABLE accounts ADD COLUMN display_name VARCHAR(60) CHARACTER SET utf8mb4 COLLATE ', @hw_c, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

SET @hw_c := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'id');
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'courier_collected_at');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN courier_collected_at DATETIME(3) NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'courier_collected_method');
SET @hw_sql := IF(@hw_exists = 0, CONCAT('ALTER TABLE orders ADD COLUMN courier_collected_method VARCHAR(20) CHARACTER SET utf8mb4 COLLATE ', @hw_c, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'courier_collected_amount');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN courier_collected_amount INT UNSIGNED NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

SET @hw_c := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'table_tabs' AND COLUMN_NAME = 'id');
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'table_tabs' AND COLUMN_NAME = 'extra_tables');
SET @hw_sql := IF(@hw_exists = 0, CONCAT('ALTER TABLE table_tabs ADD COLUMN extra_tables VARCHAR(60) CHARACTER SET utf8mb4 COLLATE ', @hw_c, ' NOT NULL DEFAULT '''''), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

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
SET @hw_coll := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'id');
SET @hw_now := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kitchen_alerts' AND COLUMN_NAME = 'id');
SET @hw_sql := IF(@hw_coll IS NOT NULL AND @hw_now IS NOT NULL AND @hw_coll <> @hw_now, CONCAT('ALTER TABLE kitchen_alerts CONVERT TO CHARACTER SET utf8mb4 COLLATE ', @hw_coll), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_acc := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'accounts' AND COLUMN_NAME = 'id');
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kitchen_alerts' AND COLUMN_NAME = 'created_by');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE kitchen_alerts MODIFY created_by CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kitchen_alerts' AND COLUMN_NAME = 'seen_by');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE kitchen_alerts MODIFY seen_by CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- v5 · Fase 3: facturación electrónica. Una fila por comprobante; misma collation que receipts.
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
SET @hw_coll := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'receipts' AND COLUMN_NAME = 'id');
SET @hw_now := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'einvoices' AND COLUMN_NAME = 'id');
SET @hw_sql := IF(@hw_coll IS NOT NULL AND @hw_now IS NOT NULL AND @hw_coll <> @hw_now, CONCAT('ALTER TABLE einvoices CONVERT TO CHARACTER SET utf8mb4 COLLATE ', @hw_coll), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- v5.1 · Super Admin «Planes y precios»: historial de cambios. changed_by con la collation de accounts.id.
CREATE TABLE IF NOT EXISTS pricing_log (
  id CHAR(36) PRIMARY KEY,
  changed_by CHAR(36) NOT NULL,
  changed_at DATETIME(3) NOT NULL,
  before_json MEDIUMTEXT NOT NULL,
  after_json MEDIUMTEXT NOT NULL,
  INDEX idx_pricing_log (changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET @hw_acc := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'accounts' AND COLUMN_NAME = 'id');
SET @hw_cur := (SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pricing_log' AND COLUMN_NAME = 'changed_by');
SET @hw_sql := IF(@hw_acc IS NOT NULL AND @hw_cur IS NOT NULL AND @hw_cur <> @hw_acc, CONCAT('ALTER TABLE pricing_log MODIFY changed_by CHAR(36) CHARACTER SET utf8mb4 COLLATE ', @hw_acc, ' NOT NULL'), 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- v5.5 · «Gestionar»: pagos registrados a mano en efectivo o por transferencia. Contenido y estado del servicio van en site_settings.
SET @hw_type := (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'method');
SET @hw_sql := IF(@hw_type IS NOT NULL AND @hw_type NOT LIKE '%efectivo%', 'ALTER TABLE payments MODIFY method ENUM(''wompi'',''nequi'',''bancolombia'',''daviplata'',''efectivo'',''transferencia'') NOT NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- v5.6 · Autorización de datos personales: versión de la política aceptada en cada pedido (la fecha es created_at).
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'privacy_version');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE orders ADD COLUMN privacy_version VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;

-- v5.7 · Promociones: movimiento de $0 en Pagos, y qué promoción usó cada pago.
SET @hw_type := (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'method');
SET @hw_sql := IF(@hw_type IS NOT NULL AND @hw_type NOT LIKE '%promocion%', 'ALTER TABLE payments MODIFY method ENUM(''wompi'',''nequi'',''bancolombia'',''daviplata'',''efectivo'',''transferencia'',''promocion'') NOT NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
SET @hw_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'promo_id');
SET @hw_sql := IF(@hw_exists = 0, 'ALTER TABLE payments ADD COLUMN promo_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL', 'SELECT 1');
PREPARE hw_statement FROM @hw_sql; EXECUTE hw_statement; DEALLOCATE PREPARE hw_statement;
-- «Primer mes gratis» de la propuesta. Solo se crea la primera vez; no mueve fechas hasta aplicarla en Gestionar.
INSERT IGNORE INTO site_settings (`key`, value) VALUES ('promos', '[{"id":"primer-mes-gratis","name":"Primer mes gratis","kind":"free","unit":"month","amount":1,"plans":["pro","multi"],"from":"2026-12-24","to":"2027-01-10","on":true,"visible":true}]');
