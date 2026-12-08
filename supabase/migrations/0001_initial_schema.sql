-- Tiendas Bros POS — Supabase PostgreSQL Mirror Schema (Free Tier)
-- Mirrors SQLite tables 1..16 (sync_outbox is SQLite-local only)

CREATE TABLE IF NOT EXISTS public.store_settings (
  id UUID PRIMARY KEY,
  store_name TEXT NOT NULL DEFAULT 'Tiendas Bros',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  receipt_header_text TEXT NOT NULL DEFAULT '',
  receipt_footer_text TEXT NOT NULL DEFAULT '¡Gracias por su compra!',
  receipt_column_width SMALLINT NOT NULL DEFAULT 42 CHECK (receipt_column_width IN (42, 48)),
  weekly_cutoff_day SMALLINT NOT NULL DEFAULT 0 CHECK (weekly_cutoff_day BETWEEN 0 AND 6),
  weekly_cutoff_time TEXT NOT NULL DEFAULT '09:00',
  iva_rate_bps INTEGER NOT NULL DEFAULT 1300,
  phase2_dte_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  lan_relay_token TEXT NOT NULL DEFAULT '',
  allow_cashier_physical_count BOOLEAN NOT NULL DEFAULT FALSE,
  primary_preset TEXT NOT NULL DEFAULT 'neutral',
  primary_custom_hex TEXT,
  initial_excel_imported_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.devices (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  code_prefix TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('windows', 'android')),
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'cashier')),
  pin_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  phone TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY,
  internal_code INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public.categories(id),
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id),
  units_per_package INTEGER,
  last_package_cost_cents BIGINT,
  avg_unit_cost_micro_usd BIGINT NOT NULL DEFAULT 0,
  sale_price_cents BIGINT,
  min_stock_x10k BIGINT NOT NULL DEFAULT 30000,
  is_quick_access BOOLEAN NOT NULL DEFAULT FALSE,
  needs_physical_count BOOLEAN NOT NULL DEFAULT FALSE,
  is_tax_exempt BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.product_barcodes (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  barcode TEXT NOT NULL UNIQUE,
  label TEXT,
  created_by_user_id UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.product_presentations (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  units_quantity_x10k BIGINT NOT NULL CHECK (units_quantity_x10k > 0),
  sale_price_cents BIGINT NOT NULL CHECK (sale_price_cents > 0),
  barcode TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  nit TEXT,
  nrc TEXT,
  giro TEXT,
  address TEXT,
  email TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.cash_sessions (
  id UUID PRIMARY KEY,
  opened_at TIMESTAMPTZ NOT NULL,
  opened_by_user_id UUID NOT NULL REFERENCES public.users(id),
  opening_device_id UUID NOT NULL REFERENCES public.devices(id),
  opening_float_cents BIGINT NOT NULL DEFAULT 0,
  merged_into_session_id UUID REFERENCES public.cash_sessions(id),
  closed_at TIMESTAMPTZ,
  closed_by_user_id UUID REFERENCES public.users(id),
  expected_cash_cents BIGINT,
  counted_cash_cents BIGINT,
  difference_cents BIGINT,
  status TEXT NOT NULL CHECK (status IN ('open', 'merged_pending_review', 'merged', 'closed')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cash_session_movements (
  id UUID PRIMARY KEY,
  cash_session_id UUID NOT NULL REFERENCES public.cash_sessions(id),
  device_id UUID NOT NULL REFERENCES public.devices(id),
  user_id UUID NOT NULL REFERENCES public.users(id),
  authorized_by_user_id UUID REFERENCES public.users(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('cash_in', 'cash_out', 'drawer_no_sale')),
  amount_cents BIGINT NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY,
  ticket_number TEXT NOT NULL UNIQUE,
  cash_session_id UUID REFERENCES public.cash_sessions(id),
  device_id UUID NOT NULL REFERENCES public.devices(id),
  user_id UUID NOT NULL REFERENCES public.users(id),
  sold_at TIMESTAMPTZ NOT NULL,
  subtotal_cents BIGINT NOT NULL,
  iva_amount_cents BIGINT NOT NULL DEFAULT 0,
  total_cents BIGINT NOT NULL,
  total_cost_micro_usd BIGINT NOT NULL DEFAULT 0,
  total_profit_micro_usd BIGINT NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash')),
  cash_received_cents BIGINT NOT NULL,
  change_given_cents BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'voided')),
  authorized_by_user_id UUID REFERENCES public.users(id),
  customer_id UUID REFERENCES public.customers(id),
  document_type TEXT NOT NULL DEFAULT 'ticket' CHECK (document_type IN ('ticket', 'fcf', 'ccf')),
  dte_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sale_items (
  id UUID PRIMARY KEY,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id),
  presentation_id UUID REFERENCES public.product_presentations(id),
  product_name_snapshot TEXT NOT NULL,
  quantity_units_x10k BIGINT NOT NULL CHECK (quantity_units_x10k > 0),
  unit_price_cents BIGINT NOT NULL,
  unit_cost_snapshot_micro_usd BIGINT NOT NULL DEFAULT 0,
  line_total_cents BIGINT NOT NULL,
  line_profit_micro_usd BIGINT NOT NULL DEFAULT 0,
  is_manual_price BOOLEAN NOT NULL DEFAULT FALSE,
  is_manual_item BOOLEAN NOT NULL DEFAULT FALSE,
  authorized_by_user_id UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchases (
  id UUID PRIMARY KEY,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id),
  device_id UUID NOT NULL REFERENCES public.devices(id),
  user_id UUID NOT NULL REFERENCES public.users(id),
  purchased_at TIMESTAMPTZ NOT NULL,
  invoice_number TEXT,
  total_cost_cents BIGINT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchase_items (
  id UUID PRIMARY KEY,
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  packages_qty_x10k BIGINT,
  units_per_package INTEGER,
  total_units_x10k BIGINT NOT NULL CHECK (total_units_x10k > 0),
  package_cost_cents BIGINT,
  total_cost_cents BIGINT NOT NULL,
  unit_cost_micro_usd BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES public.products(id),
  movement_type TEXT NOT NULL CHECK (
    movement_type IN ('initial_balance', 'purchase', 'sale', 'sale_void', 'physical_count')
  ),
  quantity_delta_x10k BIGINT NOT NULL,
  unit_cost_snapshot_micro_usd BIGINT NOT NULL DEFAULT 0,
  reference_id UUID,
  device_id UUID NOT NULL REFERENCES public.devices(id),
  user_id UUID NOT NULL REFERENCES public.users(id),
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.physical_counts (
  id UUID PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('pending', 'category', 'supplier', 'general')),
  scope_filter_id UUID,
  status TEXT NOT NULL CHECK (status IN ('in_progress', 'applied', 'cancelled')),
  started_at TIMESTAMPTZ NOT NULL,
  applied_at TIMESTAMPTZ,
  device_id UUID NOT NULL REFERENCES public.devices(id),
  user_id UUID NOT NULL REFERENCES public.users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.physical_count_items (
  id UUID PRIMARY KEY,
  physical_count_id UUID NOT NULL REFERENCES public.physical_counts(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  theoretical_stock_x10k BIGINT NOT NULL,
  counted_stock_x10k BIGINT,
  adjustment_delta_x10k BIGINT,
  unit_cost_snapshot_micro_usd BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.weekly_cycles (
  id UUID PRIMARY KEY,
  week_start_date DATE NOT NULL,
  week_end_date DATE NOT NULL,
  cutoff_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
  sales_total_cents BIGINT NOT NULL DEFAULT 0,
  cost_total_micro_usd BIGINT NOT NULL DEFAULT 0,
  profit_total_micro_usd BIGINT NOT NULL DEFAULT 0,
  units_sold_x10k BIGINT NOT NULL DEFAULT 0,
  lines_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profit_withdrawals (
  id UUID PRIMARY KEY,
  weekly_cycle_id UUID REFERENCES public.weekly_cycles(id),
  withdrawn_at TIMESTAMPTZ NOT NULL,
  period_label TEXT NOT NULL,
  responsible_name TEXT NOT NULL,
  covered_sales_cents BIGINT NOT NULL DEFAULT 0,
  withdrawn_profit_cents BIGINT NOT NULL,
  cycle_profit_audit_cents BIGINT NOT NULL DEFAULT 0,
  difference_cents BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  recorded_by_user_id UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
