-- ============================================================================
-- VELO OMS — COMPLETE POSTGRESQL / SUPABASE SCHEMA (SRI LANKA E-COMMERCE OMS)
-- Migration: 001_velo_oms_schema.sql
-- Features:
--   • Multi-tenant Organization + Multi-Branch isolation with strict RLS
--   • Bi-directional Velo.ai sync tables + encrypted token storage + sync logs
--   • Automated PostgreSQL triggers for Committed / Available stock reservation
--   • Batch & Expiry Lot tracking, GRN auto-stock-increment, Customer/Supplier Returns
--   • Sri Lankan COD logistics, delivery attempts, courier reconciliation, P&L ledger
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------
CREATE TYPE order_status_enum AS ENUM (
  'New',
  'In Progress',
  'Shipped',
  'Out for Delivery',
  'Follow-up Needed',
  'Delivered',
  'Canceled',
  'Return Marked',
  'Return Received'
);

CREATE TYPE payment_status_enum AS ENUM ('Pending', 'Paid', 'Partial', 'Refunded');
CREATE TYPE order_source_enum AS ENUM ('Velo AI', 'Manual', 'Website', 'Phone');
CREATE TYPE staff_role_enum AS ENUM ('Admin', 'Manager', 'Sales Handler', 'Packer');
CREATE TYPE stock_movement_type AS ENUM (
  'GRN_IN',
  'ORDER_RESERVE',
  'ORDER_SHIP',
  'ORDER_CANCEL_RELEASE',
  'CUSTOMER_RETURN_RESTOCK',
  'CUSTOMER_RETURN_DAMAGED',
  'SUPPLIER_RETURN_OUT',
  'BRANCH_TRANSFER_IN',
  'BRANCH_TRANSFER_OUT',
  'STOCK_COUNT_ADJUST'
);

-- ----------------------------------------------------------------------------
-- 1. ORGANIZATIONS, BRANCHES & STAFF
-- ----------------------------------------------------------------------------
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  br_number TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  city TEXT DEFAULT 'Colombo',
  logo_url TEXT,
  receipt_footer TEXT DEFAULT 'Thank you for shopping with us! Exchange within 7 days with receipt.',
  plan TEXT NOT NULL DEFAULT 'Velo OMS Pro',
  monthly_order_limit INTEGER NOT NULL DEFAULT 2500,
  monthly_message_limit INTEGER NOT NULL DEFAULT 5000,
  messages_sent_this_month INTEGER NOT NULL DEFAULT 0,
  timezone TEXT NOT NULL DEFAULT 'Asia/Colombo',
  currency TEXT NOT NULL DEFAULT 'LKR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code)
);

CREATE TABLE staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role staff_role_enum NOT NULL DEFAULT 'Sales Handler',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, email)
);

-- Helper function for RLS organization scoping
CREATE OR REPLACE FUNCTION public.current_user_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT organization_id
  FROM staff_members
  WHERE auth_user_id = auth.uid() AND is_active = TRUE;
$$;

-- ----------------------------------------------------------------------------
-- 2. VELO.AI INTEGRATION & BI-DIRECTIONAL SYNC LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE velo_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  velo_email TEXT NOT NULL,
  velo_user_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  workspace_name TEXT,
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  webhook_secret TEXT,
  sync_products_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sync_customers_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sync_inbound_orders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sync_outbound_status_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_connected BOOLEAN NOT NULL DEFAULT TRUE,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE velo_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  stream TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('Inbound', 'Outbound', 'Bi-Directional')),
  records_processed INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('Success', 'Warning', 'Failed')),
  message TEXT,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. CATALOG: CATEGORIES, PRODUCTS, VARIANTS & INVENTORY BATCHES
-- ----------------------------------------------------------------------------
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, slug)
);

CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  velo_product_id TEXT,
  name TEXT NOT NULL,
  description TEXT,
  brand TEXT,
  uom TEXT NOT NULL DEFAULT 'pcs',
  image_urls TEXT[] DEFAULT '{}',
  tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  sync_to_velo BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  velo_variant_id TEXT,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  on_hand INTEGER NOT NULL DEFAULT 0,
  committed INTEGER NOT NULL DEFAULT 0,
  available INTEGER GENERATED ALWAYS AS (GREATEST(on_hand - committed, 0)) STORED,
  incoming INTEGER NOT NULL DEFAULT 0,
  low_stock_threshold INTEGER NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, sku)
);

CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  city TEXT,
  address TEXT,
  payment_terms TEXT DEFAULT 'Net 30',
  unpaid_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE inventory_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  batch_number TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expiry_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES inventory_batches(id) ON DELETE SET NULL,
  movement_type stock_movement_type NOT NULL,
  quantity_delta INTEGER NOT NULL,
  reference_type TEXT,
  reference_id UUID,
  note TEXT,
  created_by UUID REFERENCES staff_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. SUPPLY CHAIN: PURCHASE ORDERS, GRNs, SUPPLIER & CUSTOMER RETURNS
-- ----------------------------------------------------------------------------
CREATE TABLE purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  po_number TEXT NOT NULL,
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date DATE,
  status TEXT NOT NULL DEFAULT 'Ordered' CHECK (status IN ('Draft', 'Ordered', 'Partial', 'Received', 'Canceled')),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, po_number)
);

CREATE TABLE purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  ordered_qty INTEGER NOT NULL,
  received_qty INTEGER NOT NULL DEFAULT 0,
  unit_cost NUMERIC(12, 2) NOT NULL
);

CREATE TABLE grns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
  grn_number TEXT NOT NULL,
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Received',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, grn_number)
);

CREATE TABLE grn_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grn_id UUID NOT NULL REFERENCES grns(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  batch_number TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(12, 2) NOT NULL,
  expiry_date DATE
);

-- ----------------------------------------------------------------------------
-- 5. CRM, COURIERS, ORDERS, ORDER ITEMS, DELIVERY ATTEMPTS & INVOICES
-- ----------------------------------------------------------------------------
CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  velo_contact_id TEXT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL, -- normalized +947XXXXXXXX
  email TEXT,
  address TEXT,
  city TEXT,
  district TEXT,
  total_orders INTEGER NOT NULL DEFAULT 0,
  delivered_orders INTEGER NOT NULL DEFAULT 0,
  returned_orders INTEGER NOT NULL DEFAULT 0,
  total_spent NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, phone)
);

CREATE TABLE courier_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  colombo_rate NUMERIC(10, 2) NOT NULL DEFAULT 300,
  suburbs_rate NUMERIC(10, 2) NOT NULL DEFAULT 350,
  outstation_rate NUMERIC(10, 2) NOT NULL DEFAULT 420,
  cod_fee_percent NUMERIC(5, 2) NOT NULL DEFAULT 1.5,
  tracking_url_template TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  velo_order_id TEXT,
  order_number TEXT NOT NULL,
  order_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivery_date DATE,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  product_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_status payment_status_enum NOT NULL DEFAULT 'Pending',
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'COD',
  status order_status_enum NOT NULL DEFAULT 'New',
  source order_source_enum NOT NULL DEFAULT 'Manual',
  priority BOOLEAN NOT NULL DEFAULT FALSE,
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  is_exchange BOOLEAN NOT NULL DEFAULT FALSE,
  handler_name TEXT,
  courier_partner_id UUID REFERENCES courier_partners(id) ON DELETE SET NULL,
  courier_name TEXT,
  tracking_number TEXT,
  delivery_address TEXT,
  city TEXT,
  district TEXT,
  contact_attempts_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, order_number)
);

CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  variant_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL,
  unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12, 2) NOT NULL
);

CREATE TABLE delivery_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('Phone', 'SMS', 'WhatsApp', 'Telegram', 'Email', 'Courier Note')),
  outcome TEXT,
  comment TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pdf_url TEXT,
  waybill_url TEXT,
  UNIQUE (organization_id, invoice_number)
);

CREATE TABLE supplier_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  return_number TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  credit_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE customer_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  return_number TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  disposition TEXT NOT NULL CHECK (disposition IN ('Restock Available', 'Damaged / Quarantine')),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'Processed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. ACCOUNTING: BANK ACCOUNTS, EXPENSES, OTHER INCOME & CALENDAR
-- ----------------------------------------------------------------------------
CREATE TABLE bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  bank_name TEXT NOT NULL,
  account_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  branch_name TEXT,
  account_type TEXT NOT NULL DEFAULT 'Bank' CHECK (account_type IN ('Bank', 'Cash Drawer')),
  current_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  bank_account_id UUID REFERENCES bank_accounts(id) ON DELETE SET NULL,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE other_income (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  bank_account_id UUID REFERENCES bank_accounts(id) ON DELETE SET NULL,
  income_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  event_date DATE NOT NULL,
  event_time TEXT,
  event_type TEXT NOT NULL DEFAULT 'General',
  description TEXT,
  related_order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. AUTOMATED INVENTORY RESERVATION & STOCK TRIGGERS
-- ----------------------------------------------------------------------------

-- A) Reserve stock when an order item is added to a non-draft New/In Progress order
CREATE OR REPLACE FUNCTION fn_order_item_reserve_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_order orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = NEW.order_id;
  IF NOT v_order.is_draft AND v_order.status IN ('New', 'In Progress') THEN
    UPDATE product_variants
    SET committed = committed + NEW.quantity,
        updated_at = NOW()
    WHERE id = NEW.variant_id;

    INSERT INTO stock_movements (
      organization_id, branch_id, variant_id, movement_type, quantity_delta, reference_type, reference_id, note
    ) VALUES (
      NEW.organization_id, v_order.branch_id, NEW.variant_id, 'ORDER_RESERVE', -NEW.quantity, 'order', NEW.order_id,
      'Reserved stock for Order #' || v_order.order_number
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_order_item_reserve_stock
AFTER INSERT ON order_items
FOR EACH ROW
EXECUTE FUNCTION fn_order_item_reserve_stock();

-- B) Adjust committed & on_hand when an order changes status (Draft -> New, New -> Shipped, -> Canceled, -> Return Received)
CREATE OR REPLACE FUNCTION fn_order_status_stock_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  rec RECORD;
BEGIN
  -- 1. Draft converted to confirmed order
  IF OLD.is_draft = TRUE AND NEW.is_draft = FALSE AND NEW.status IN ('New', 'In Progress') THEN
    FOR rec IN SELECT * FROM order_items WHERE order_id = NEW.id LOOP
      UPDATE product_variants
      SET committed = committed + rec.quantity, updated_at = NOW()
      WHERE id = rec.variant_id;
    END LOOP;
    RETURN NEW;
  END IF;

  -- Ignore if status did not change or order is still a draft
  IF OLD.status = NEW.status OR NEW.is_draft = TRUE THEN
    RETURN NEW;
  END IF;

  -- 2. Moving from unshipped (New / In Progress) -> Shipped / Out for Delivery / Delivered: deduct on_hand & release committed
  IF OLD.status IN ('New', 'In Progress') AND NEW.status IN ('Shipped', 'Out for Delivery', 'Delivered') THEN
    FOR rec IN SELECT * FROM order_items WHERE order_id = NEW.id LOOP
      UPDATE product_variants
      SET on_hand = GREATEST(on_hand - rec.quantity, 0),
          committed = GREATEST(committed - rec.quantity, 0),
          updated_at = NOW()
      WHERE id = rec.variant_id;

      INSERT INTO stock_movements (
        organization_id, branch_id, variant_id, movement_type, quantity_delta, reference_type, reference_id, note
      ) VALUES (
        NEW.organization_id, NEW.branch_id, rec.variant_id, 'ORDER_SHIP', -rec.quantity, 'order', NEW.id,
        'Dispatched Order #' || NEW.order_number
      );
    END LOOP;
  END IF;

  -- 3. Moving from unshipped -> Canceled: release committed reservation
  IF OLD.status IN ('New', 'In Progress') AND NEW.status = 'Canceled' THEN
    FOR rec IN SELECT * FROM order_items WHERE order_id = NEW.id LOOP
      UPDATE product_variants
      SET committed = GREATEST(committed - rec.quantity, 0),
          updated_at = NOW()
      WHERE id = rec.variant_id;

      INSERT INTO stock_movements (
        organization_id, branch_id, variant_id, movement_type, quantity_delta, reference_type, reference_id, note
      ) VALUES (
        NEW.organization_id, NEW.branch_id, rec.variant_id, 'ORDER_CANCEL_RELEASE', rec.quantity, 'order', NEW.id,
        'Released reservation for Canceled Order #' || NEW.order_number
      );
    END LOOP;
  END IF;

  -- 4. Moving from shipped/return marked -> Return Received: restock on_hand
  IF OLD.status IN ('Shipped', 'Out for Delivery', 'Follow-up Needed', 'Return Marked') AND NEW.status = 'Return Received' THEN
    FOR rec IN SELECT * FROM order_items WHERE order_id = NEW.id LOOP
      UPDATE product_variants
      SET on_hand = on_hand + rec.quantity,
          updated_at = NOW()
      WHERE id = rec.variant_id;

      INSERT INTO stock_movements (
        organization_id, branch_id, variant_id, movement_type, quantity_delta, reference_type, reference_id, note
      ) VALUES (
        NEW.organization_id, NEW.branch_id, rec.variant_id, 'CUSTOMER_RETURN_RESTOCK', rec.quantity, 'order', NEW.id,
        'RTO Restock for Order #' || NEW.order_number
      );
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_order_status_stock_sync
AFTER UPDATE OF status, is_draft ON orders
FOR EACH ROW
EXECUTE FUNCTION fn_order_status_stock_sync();

-- C) GRN Receipt automatically increments on_hand stock and creates an inventory batch
CREATE OR REPLACE FUNCTION fn_grn_item_increment_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_grn grns%ROWTYPE;
BEGIN
  SELECT * INTO v_grn FROM grns WHERE id = NEW.grn_id;

  UPDATE product_variants
  SET on_hand = on_hand + NEW.quantity,
      cost_price = NEW.unit_cost,
      updated_at = NOW()
  WHERE id = NEW.variant_id;

  INSERT INTO inventory_batches (
    organization_id, branch_id, variant_id, supplier_id, batch_number, quantity, unit_cost, received_date, expiry_date
  ) VALUES (
    v_grn.organization_id, v_grn.branch_id, NEW.variant_id, v_grn.supplier_id,
    NEW.batch_number, NEW.quantity, NEW.unit_cost, v_grn.received_date, NEW.expiry_date
  );

  INSERT INTO stock_movements (
    organization_id, branch_id, variant_id, movement_type, quantity_delta, reference_type, reference_id, note
  ) VALUES (
    v_grn.organization_id, v_grn.branch_id, NEW.variant_id, 'GRN_IN', NEW.quantity, 'grn', NEW.grn_id,
    'GRN #' || v_grn.grn_number || ' received'
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_grn_item_increment_stock
AFTER INSERT ON grn_items
FOR EACH ROW
EXECUTE FUNCTION fn_grn_item_increment_stock();

-- ----------------------------------------------------------------------------
-- 8. ROW-LEVEL SECURITY (RLS) POLICIES BY ORGANIZATION_ID
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
  org_tables TEXT[] := ARRAY[
    'branches', 'staff_members', 'velo_integrations', 'velo_sync_logs',
    'categories', 'products', 'product_variants', 'inventory_batches',
    'stock_movements', 'suppliers', 'purchase_orders', 'grns',
    'customers', 'courier_partners', 'orders', 'order_items',
    'delivery_attempts', 'invoices', 'supplier_returns', 'customer_returns',
    'bank_accounts', 'expenses', 'other_income', 'calendar_events'
  ];
BEGIN
  ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
  CREATE POLICY org_isolation_organizations ON organizations
    USING (id IN (SELECT public.current_user_org_ids()));

  FOREACH t IN ARRAY org_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY org_isolation_%I ON %I FOR ALL USING (organization_id IN (SELECT public.current_user_org_ids())) WITH CHECK (organization_id IN (SELECT public.current_user_org_ids()))',
      t, t
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 9. PERFORMANCE INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX idx_orders_org_status ON orders (organization_id, status);
CREATE INDEX idx_orders_org_tracking ON orders (organization_id, tracking_number);
CREATE INDEX idx_orders_org_date ON orders (organization_id, order_date DESC);
CREATE INDEX idx_customers_org_phone ON customers (organization_id, phone);
CREATE INDEX idx_variants_org_sku ON product_variants (organization_id, sku);
CREATE INDEX idx_batches_expiry ON inventory_batches (organization_id, expiry_date) WHERE expiry_date IS NOT NULL;
CREATE INDEX idx_expenses_org_date ON expenses (organization_id, expense_date DESC);
CREATE INDEX idx_velo_logs_org_time ON velo_sync_logs (organization_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 10. SUPABASE POSTGREST ROLE GRANTS
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
