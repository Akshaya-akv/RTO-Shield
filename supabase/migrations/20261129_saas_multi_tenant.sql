-- =========================================================================
-- RTO-SHIELD MULTI-TENANT SAAS DATABASE MIGRATION
-- Compatible with Supabase PostgreSQL Free Tier & In-Memory Fallback
-- Preserves existing demo orders, customer history, and settings
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ORGANIZATIONS
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    billing_tier TEXT NOT NULL DEFAULT 'FREE', -- 'FREE', 'GROWTH', 'ENTERPRISE'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. USERS & MEMBERSHIPS
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'OWNER', -- 'OWNER', 'ADMIN', 'VIEWER'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. STORES
CREATE TABLE IF NOT EXISTS stores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    platform TEXT NOT NULL, -- 'SHOPIFY', 'WOOCOMMERCE', 'CUSTOM_JS', 'CUSTOM_NODE', 'GENERIC'
    currency TEXT NOT NULL DEFAULT 'INR',
    country TEXT NOT NULL DEFAULT 'IN',
    status TEXT NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'PAUSED', 'PENDING_INSTALLATION'
    is_sandbox BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stores_org_id ON stores (organization_id);

-- 4. INTEGRATIONS
CREATE TABLE IF NOT EXISTS integrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'DISCONNECTED', -- 'CONNECTED', 'DISCONNECTED', 'ERROR'
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_ping_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_integrations_store_id ON integrations (store_id);

-- 5. API KEYS
CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    key_prefix TEXT NOT NULL,       -- e.g. 'rto_live_9b4a' or 'rto_test_3f1a'
    key_hash TEXT NOT NULL UNIQUE,  -- SHA-256 hash of the complete secret key
    environment TEXT NOT NULL DEFAULT 'live', -- 'live', 'sandbox'
    is_active BOOLEAN NOT NULL DEFAULT true,
    last_used_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys (key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_store ON api_keys (store_id);

-- 6. CUSTOMER HISTORY (Extend existing table)
CREATE TABLE IF NOT EXISTS customer_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone TEXT NOT NULL UNIQUE,
    customer_name TEXT,
    delivered_count INTEGER NOT NULL DEFAULT 0,
    rto_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE customer_history ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
ALTER TABLE customer_history ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES stores(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_customer_history_phone ON customer_history (phone);

-- 7. ORDERS (Extend existing table)
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    pincode TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    cart_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    cart_value NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    initial_payment_method TEXT NOT NULL,
    risk_score INTEGER NOT NULL,
    risk_level TEXT NOT NULL,
    ai_reasons JSONB NOT NULL DEFAULT '{}'::jsonb,
    intervention_triggered BOOLEAN NOT NULL DEFAULT false,
    final_payment_method TEXT NOT NULL,
    order_status TEXT NOT NULL DEFAULT 'CONFIRMED',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES stores(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS external_order_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS lifecycle_status TEXT NOT NULL DEFAULT 'CREATED'; -- 'CREATED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RTO'
ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_sandbox BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_orders_store_id ON orders (store_id);
CREATE INDEX IF NOT EXISTS idx_orders_lifecycle ON orders (lifecycle_status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at DESC);

-- 8. RISK ASSESSMENTS
CREATE TABLE IF NOT EXISTS risk_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    risk_score INTEGER NOT NULL,
    risk_level TEXT NOT NULL,
    risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
    recommendation TEXT NOT NULL,
    explanation TEXT NOT NULL,
    telemetry JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_risk_assessments_order ON risk_assessments (order_id);

-- 9. RISK EVENTS (Order Lifecycle tracking)
CREATE TABLE IF NOT EXISTS risk_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL, -- 'order.created', 'order.evaluated', 'order.high_risk', 'order.prepaid_converted', 'order.shipped', 'order.delivered', 'order.rto'
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_risk_events_store ON risk_events (store_id);
CREATE INDEX IF NOT EXISTS idx_risk_events_type ON risk_events (event_type);

-- 10. MERCHANT SETTINGS (Store-specific & Default)
CREATE TABLE IF NOT EXISTS merchant_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    high_risk_threshold INTEGER NOT NULL DEFAULT 75,
    medium_risk_threshold INTEGER NOT NULL DEFAULT 40,
    cod_fee_discount NUMERIC(10, 2) NOT NULL DEFAULT 50.00,
    estimated_rto_cost NUMERIC(10, 2) NOT NULL DEFAULT 180.00,
    enable_cod_intervention BOOLEAN NOT NULL DEFAULT true,
    enable_prepaid_discount BOOLEAN NOT NULL DEFAULT true,
    auto_hold_high_risk BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 11. WEBHOOK ENDPOINTS
CREATE TABLE IF NOT EXISTS webhook_endpoints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    secret_hash TEXT NOT NULL,
    events JSONB NOT NULL DEFAULT '["order.evaluated", "order.high_risk", "order.prepaid_converted"]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 12. WEBHOOK DELIVERIES
CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_endpoint_id UUID REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    response_status INTEGER,
    status TEXT NOT NULL DEFAULT 'PENDING', -- 'SUCCESS', 'FAILED', 'RETRYING'
    error_message TEXT,
    attempts INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 13. USAGE RECORDS
CREATE TABLE IF NOT EXISTS usage_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    period_month TEXT NOT NULL, -- '2026-11'
    evaluations_count INTEGER NOT NULL DEFAULT 0,
    blocked_count INTEGER NOT NULL DEFAULT 0,
    converted_count INTEGER NOT NULL DEFAULT 0,
    rto_prevented_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE (store_id, period_month)
);

-- =========================================================================
-- SEED INITIAL MULTI-TENANT ENTITIES (Safely id-preserving)
-- =========================================================================

-- Seed Demo Organization
INSERT INTO organizations (id, name, slug, billing_tier)
VALUES ('00000000-0000-0000-0000-000000000001', 'Apex Commerce Group', 'apex-commerce', 'GROWTH')
ON CONFLICT (slug) DO NOTHING;

-- Seed Demo Stores
INSERT INTO stores (id, organization_id, name, url, platform, currency, status, is_sandbox)
VALUES 
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Apex Electronics (Shopify)', 'https://apex-electronics.myshopify.com', 'SHOPIFY', 'INR', 'ACTIVE', false),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Apex Gear (WooCommerce)', 'https://store.apexgear.in', 'WOOCOMMERCE', 'INR', 'ACTIVE', false),
    ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'RTO-Shield Simulator (Sandbox)', 'https://rto-shield.live/storefront', 'CUSTOM_JS', 'INR', 'ACTIVE', true)
ON CONFLICT (id) DO NOTHING;
