-- Tiendas Bros POS — SQLite Initial Schema (Offline-First WAL)
-- Aligned with product.md v1.5 (§6) & specs/01..07
-- Monetary storage:
--   *_cents      = INTEGER USD cents ($1.75 -> 175)
--   *_micro_usd  = INTEGER ten-thousandths of USD ($0.4517 -> 4517)
--   *_units_x10k = INTEGER ten-thousandths of unit (2.6667 -> 26667; 1 -> 10000)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS store_settings (
  id TEXT PRIMARY KEY,
  store_name TEXT NOT NULL DEFAULT 'Tiendas Bros',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  receipt_header_text TEXT NOT NULL DEFAULT '',
  receipt_footer_text TEXT NOT NULL DEFAULT '¡Gracias por su compra!',
  receipt_column_width INTEGER NOT NULL DEFAULT 42 CHECK (receipt_column_width IN (42, 48)),
  weekly_cutoff_day INTEGER NOT NULL DEFAULT 0 CHECK (weekly_cutoff_day BETWEEN 0 AND 6),
  weekly_cutoff_time TEXT NOT NULL DEFAULT '09:00',
  iva_rate_bps INTEGER NOT NULL DEFAULT 1300,
  phase2_dte_enabled INTEGER NOT NULL DEFAULT 0 CHECK (phase2_dte_enabled IN (0, 1)),
  lan_relay_token TEXT NOT NULL DEFAULT '',
  allow_cashier_physical_count INTEGER NOT NULL DEFAULT 0 CHECK (allow_cashier_physical_count IN (0, 1)),
  primary_preset TEXT NOT NULL DEFAULT 'neutral',
  primary_custom_hex TEXT,
  initial_excel_imported_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code_prefix TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('windows', 'android')),
  is_current_device INTEGER NOT NULL DEFAULT 0 CHECK (is_current_device IN (0, 1)),
  last_sync_at TEXT,
  printer_mode TEXT NOT NULL DEFAULT 'unconfigured' CHECK (printer_mode IN ('usb_local', 'lan_relay', 'unconfigured')),
  printer_target TEXT NOT NULL DEFAULT '',
  drawer_kick_enabled INTEGER NOT NULL DEFAULT 1 CHECK (drawer_kick_enabled IN (0, 1)),
  theme_mode TEXT NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark', 'system')),
  reduce_motion INTEGER NOT NULL DEFAULT 0 CHECK (reduce_motion IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'cashier')),
  pin_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  phone TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  internal_code INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id),
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  units_per_package INTEGER,
  last_package_cost_cents INTEGER,
  avg_unit_cost_micro_usd INTEGER NOT NULL DEFAULT 0,
  sale_price_cents INTEGER,
  min_stock_x10k INTEGER NOT NULL DEFAULT 30000,
  is_quick_access INTEGER NOT NULL DEFAULT 0 CHECK (is_quick_access IN (0, 1)),
  needs_physical_count INTEGER NOT NULL DEFAULT 0 CHECK (needs_physical_count IN (0, 1)),
  is_tax_exempt INTEGER NOT NULL DEFAULT 0 CHECK (is_tax_exempt IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  synced_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);

CREATE TABLE IF NOT EXISTS product_barcodes (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  barcode TEXT NOT NULL UNIQUE,
  label TEXT,
  created_by_user_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_product_barcodes_product ON product_barcodes(product_id);

CREATE TABLE IF NOT EXISTS product_presentations (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  units_quantity_x10k INTEGER NOT NULL CHECK (units_quantity_x10k > 0),
  sale_price_cents INTEGER NOT NULL CHECK (sale_price_cents > 0),
  barcode TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  synced_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_product_presentations_product ON product_presentations(product_id);

-- Phase 2 Foundation (El Salvador Hacienda DTE)
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  nit TEXT,
  nrc TEXT,
  giro TEXT,
  address TEXT,
  email TEXT,
  phone TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS cash_sessions (
  id TEXT PRIMARY KEY,
  opened_at TEXT NOT NULL,
  opened_by_user_id TEXT NOT NULL REFERENCES users(id),
  opening_device_id TEXT NOT NULL REFERENCES devices(id),
  opening_float_cents INTEGER NOT NULL DEFAULT 0,
  merged_into_session_id TEXT REFERENCES cash_sessions(id),
  closed_at TEXT,
  closed_by_user_id TEXT REFERENCES users(id),
  expected_cash_cents INTEGER,
  counted_cash_cents INTEGER,
  difference_cents INTEGER,
  status TEXT NOT NULL CHECK (status IN ('open', 'merged_pending_review', 'merged', 'closed')),
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_cash_sessions_status ON cash_sessions(status);

CREATE TABLE IF NOT EXISTS cash_session_movements (
  id TEXT PRIMARY KEY,
  cash_session_id TEXT NOT NULL REFERENCES cash_sessions(id),
  device_id TEXT NOT NULL REFERENCES devices(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  authorized_by_user_id TEXT REFERENCES users(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('cash_in', 'cash_out', 'drawer_no_sale')),
  amount_cents INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  ticket_number TEXT NOT NULL UNIQUE,
  cash_session_id TEXT REFERENCES cash_sessions(id),
  device_id TEXT NOT NULL REFERENCES devices(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  sold_at TEXT NOT NULL,
  subtotal_cents INTEGER NOT NULL,
  iva_amount_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL,
  total_cost_micro_usd INTEGER NOT NULL DEFAULT 0,
  total_profit_micro_usd INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash')),
  cash_received_cents INTEGER NOT NULL,
  change_given_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'voided')),
  print_status TEXT NOT NULL DEFAULT 'unprinted' CHECK (print_status IN ('printed', 'unprinted')),
  authorized_by_user_id TEXT REFERENCES users(id),
  customer_id TEXT REFERENCES customers(id),
  document_type TEXT NOT NULL DEFAULT 'ticket' CHECK (document_type IN ('ticket', 'fcf', 'ccf')),
  dte_status TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sales_sold_at ON sales(sold_at);
CREATE INDEX IF NOT EXISTS idx_sales_session ON sales(cash_session_id);

CREATE TABLE IF NOT EXISTS sale_items (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products(id),
  presentation_id TEXT REFERENCES product_presentations(id),
  product_name_snapshot TEXT NOT NULL,
  quantity_units_x10k INTEGER NOT NULL CHECK (quantity_units_x10k > 0),
  unit_price_cents INTEGER NOT NULL,
  unit_cost_snapshot_micro_usd INTEGER NOT NULL DEFAULT 0,
  line_total_cents INTEGER NOT NULL,
  line_profit_micro_usd INTEGER NOT NULL DEFAULT 0,
  is_manual_price INTEGER NOT NULL DEFAULT 0 CHECK (is_manual_price IN (0, 1)),
  is_manual_item INTEGER NOT NULL DEFAULT 0 CHECK (is_manual_item IN (0, 1)),
  authorized_by_user_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items(product_id);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  device_id TEXT NOT NULL REFERENCES devices(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  purchased_at TEXT NOT NULL,
  invoice_number TEXT,
  total_cost_cents INTEGER NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  packages_qty_x10k INTEGER,
  units_per_package INTEGER,
  total_units_x10k INTEGER NOT NULL CHECK (total_units_x10k > 0),
  package_cost_cents INTEGER,
  total_cost_cents INTEGER NOT NULL,
  unit_cost_micro_usd INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON purchase_items(purchase_id);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  movement_type TEXT NOT NULL CHECK (
    movement_type IN ('initial_balance', 'purchase', 'sale', 'sale_void', 'physical_count')
  ),
  quantity_delta_x10k INTEGER NOT NULL,
  unit_cost_snapshot_micro_usd INTEGER NOT NULL DEFAULT 0,
  reference_id TEXT,
  device_id TEXT NOT NULL REFERENCES devices(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_inv_movements_product ON inventory_movements(product_id, occurred_at);

CREATE TABLE IF NOT EXISTS physical_counts (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('pending', 'category', 'supplier', 'general')),
  scope_filter_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('in_progress', 'applied', 'cancelled')),
  started_at TEXT NOT NULL,
  applied_at TEXT,
  device_id TEXT NOT NULL REFERENCES devices(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS physical_count_items (
  id TEXT PRIMARY KEY,
  physical_count_id TEXT NOT NULL REFERENCES physical_counts(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  theoretical_stock_x10k INTEGER NOT NULL,
  counted_stock_x10k INTEGER,
  adjustment_delta_x10k INTEGER,
  unit_cost_snapshot_micro_usd INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS weekly_cycles (
  id TEXT PRIMARY KEY,
  week_start_date TEXT NOT NULL,
  week_end_date TEXT NOT NULL,
  cutoff_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
  sales_total_cents INTEGER NOT NULL DEFAULT 0,
  cost_total_micro_usd INTEGER NOT NULL DEFAULT 0,
  profit_total_micro_usd INTEGER NOT NULL DEFAULT 0,
  units_sold_x10k INTEGER NOT NULL DEFAULT 0,
  lines_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS profit_withdrawals (
  id TEXT PRIMARY KEY,
  weekly_cycle_id TEXT REFERENCES weekly_cycles(id),
  withdrawn_at TEXT NOT NULL,
  period_label TEXT NOT NULL,
  responsible_name TEXT NOT NULL,
  covered_sales_cents INTEGER NOT NULL DEFAULT 0,
  withdrawn_profit_cents INTEGER NOT NULL,
  cycle_profit_audit_cents INTEGER NOT NULL DEFAULT 0,
  difference_cents INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  recorded_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

-- Local-only transactional sync outbox (not mirrored in Supabase)
CREATE TABLE IF NOT EXISTS sync_outbox (
  id TEXT PRIMARY KEY,
  entity_table TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('upsert', 'delete')),
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'syncing', 'failed', 'synced')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_retry_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_outbox_status ON sync_outbox(status, next_retry_at);
