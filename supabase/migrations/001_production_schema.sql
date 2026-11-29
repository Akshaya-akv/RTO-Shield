-- =========================================================================
-- RTO-SHIELD PRODUCTION MIGRATION: 001_production_schema.sql
-- Idempotent schema for multi-tenant checkout risk defense
-- Compatible with Supabase Free Tier (PostgreSQL + RLS + Triggers)
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. MERCHANTS TABLE (Linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS merchants (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    store_name TEXT NOT NULL DEFAULT 'My Store',
    nudge_threshold INTEGER NOT NULL DEFAULT 40,
    lock_threshold INTEGER NOT NULL DEFAULT 75,
    upi_discount_amount INTEGER NOT NULL DEFAULT 50,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Trigger to auto-create a default merchants row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_merchant_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.merchants (id, store_name, nudge_threshold, lock_threshold, upi_discount_amount)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'store_name', split_part(NEW.email, '@', 1) || '''s Store', 'Default Store'),
        40,
        75,
        50
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_merchant_user();

-- 2. API KEYS TABLE (SHA-256 hashed secret keys)
CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
    label TEXT NOT NULL DEFAULT 'Default Key',
    key_prefix TEXT NOT NULL,         -- e.g. 'rtos_live_9a4f'
    key_hash TEXT NOT NULL UNIQUE,    -- Complete SHA-256 hex digest
    is_active BOOLEAN NOT NULL DEFAULT true,
    last_used_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_keys_merchant ON api_keys(merchant_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);

-- 3. ORDERS TABLE (Multi-tenant orders with idempotency)
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE SET NULL,
    external_order_id TEXT,
    source_app TEXT NOT NULL DEFAULT 'simulator',
    idempotency_key TEXT,
    customer_name TEXT NOT NULL DEFAULT 'Customer',
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    pincode TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT '',
    cart_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    cart_value NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    initial_payment_method TEXT NOT NULL DEFAULT 'COD',
    risk_score INTEGER NOT NULL DEFAULT 0,
    risk_level TEXT NOT NULL DEFAULT 'LOW',
    action_taken TEXT NOT NULL DEFAULT 'ALLOW',        -- 'ALLOW' | 'NUDGE' | 'LOCK_COD'
    scoring_mode TEXT NOT NULL DEFAULT 'hybrid_ai',    -- 'hybrid_ai' | 'edge_fallback'
    ai_reasons JSONB NOT NULL DEFAULT '{}'::jsonb,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    final_payment_method TEXT NOT NULL DEFAULT 'COD',
    order_status TEXT NOT NULL DEFAULT 'CONFIRMED',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Add any missing columns if orders table existed prior
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='orders' AND column_name='merchant_id') THEN
        ALTER TABLE orders ADD COLUMN merchant_id UUID REFERENCES merchants(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='orders' AND column_name='external_order_id') THEN
        ALTER TABLE orders ADD COLUMN external_order_id TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='orders' AND column_name='source_app') THEN
        ALTER TABLE orders ADD COLUMN source_app TEXT NOT NULL DEFAULT 'simulator';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='orders' AND column_name='idempotency_key') THEN
        ALTER TABLE orders ADD COLUMN idempotency_key TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='orders' AND column_name='action_taken') THEN
        ALTER TABLE orders ADD COLUMN action_taken TEXT NOT NULL DEFAULT 'ALLOW';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='orders' AND column_name='scoring_mode') THEN
        ALTER TABLE orders ADD COLUMN scoring_mode TEXT NOT NULL DEFAULT 'hybrid_ai';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='orders' AND column_name='latency_ms') THEN
        ALTER TABLE orders ADD COLUMN latency_ms INTEGER NOT NULL DEFAULT 0;
    END IF;
END $$;

-- Partial unique index on (merchant_id, idempotency_key)
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_merchant_idempotency
    ON orders(merchant_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_merchant_created ON orders(merchant_id, created_at DESC);

-- 4. CUSTOMER HISTORY TABLE (Hashed phone privacy)
CREATE TABLE IF NOT EXISTS customer_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    phone_hash TEXT NOT NULL,         -- SHA-256 of normalized 10-digit phone
    delivered_count INTEGER NOT NULL DEFAULT 0,
    rto_count INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Ensure columns exist and add unique constraint on (merchant_id, phone_hash)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='customer_history' AND column_name='merchant_id') THEN
        ALTER TABLE customer_history ADD COLUMN merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='customer_history' AND column_name='phone_hash') THEN
        ALTER TABLE customer_history ADD COLUMN phone_hash TEXT;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_history_merchant_phone 
    ON customer_history(merchant_id, phone_hash);

-- 5. API RATE LIMITS TABLE
CREATE TABLE IF NOT EXISTS api_rate_limits (
    key_id UUID NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
    window_start TIMESTAMP WITH TIME ZONE NOT NULL,
    request_count INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (key_id, window_start)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON api_rate_limits(window_start);

-- 6. ATOMIC RATE-LIMIT RPC FUNCTION
CREATE OR REPLACE FUNCTION public.check_and_increment_rate_limit(
    p_key_id UUID,
    p_limit INTEGER DEFAULT 60
)
RETURNS JSONB AS $$
DECLARE
    v_window TIMESTAMP WITH TIME ZONE;
    v_count INTEGER;
    v_allowed BOOLEAN;
    v_remaining INTEGER;
    v_reset_in_seconds INTEGER;
BEGIN
    v_window := date_trunc('minute', now());

    INSERT INTO public.api_rate_limits (key_id, window_start, request_count)
    VALUES (p_key_id, v_window, 1)
    ON CONFLICT (key_id, window_start)
    DO UPDATE SET request_count = api_rate_limits.request_count + 1
    RETURNING request_count INTO v_count;

    v_allowed := v_count <= p_limit;
    v_remaining := GREATEST(0, p_limit - v_count);
    v_reset_in_seconds := 60 - EXTRACT(SECOND FROM now())::INTEGER;

    RETURN jsonb_build_object(
        'allowed', v_allowed,
        'remaining', v_remaining,
        'reset_in_seconds', v_reset_in_seconds,
        'current_count', v_count
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. ROW-LEVEL SECURITY (RLS) POLICIES ON ALL 5 TABLES
ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_rate_limits ENABLE ROW LEVEL SECURITY;

-- Policy on merchants
DROP POLICY IF EXISTS "Merchants can read/write own record" ON merchants;
CREATE POLICY "Merchants can read/write own record"
    ON merchants FOR ALL
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

-- Policy on api_keys
DROP POLICY IF EXISTS "Merchants can manage own API keys" ON api_keys;
CREATE POLICY "Merchants can manage own API keys"
    ON api_keys FOR ALL
    USING (merchant_id = auth.uid())
    WITH CHECK (merchant_id = auth.uid());

-- Policy on orders (Allow authenticated merchants to view/edit own orders, and allow public simulator demo orders)
DROP POLICY IF EXISTS "Merchants can manage own orders" ON orders;
CREATE POLICY "Merchants can manage own orders"
    ON orders FOR ALL
    USING (merchant_id = auth.uid() OR merchant_id IS NULL)
    WITH CHECK (merchant_id = auth.uid() OR merchant_id IS NULL);

-- Policy on customer_history
DROP POLICY IF EXISTS "Merchants can manage own customer history" ON customer_history;
CREATE POLICY "Merchants can manage own customer history"
    ON customer_history FOR ALL
    USING (merchant_id = auth.uid() OR merchant_id IS NULL)
    WITH CHECK (merchant_id = auth.uid() OR merchant_id IS NULL);

-- Policy on api_rate_limits
DROP POLICY IF EXISTS "Merchants can view own rate limits" ON api_rate_limits;
CREATE POLICY "Merchants can view own rate limits"
    ON api_rate_limits FOR SELECT
    USING (key_id IN (SELECT id FROM api_keys WHERE merchant_id = auth.uid()));
