-- ============================================================================
-- VELO OMS — AUTHENTICATION, SUBSCRIPTIONS & MULTI-ORGANIZATION MEMBERSHIPS
-- Migration: 003_auth_subscriptions_multi_org.sql
-- Features:
--   • Payment-gated subscription entitlement fields on organizations
--   • Super Admin role registry (user_profiles)
--   • Many-to-many user_business_memberships (user_id <-> shop_id)
--   • Safe idempotent backfill of existing business owners & staff
--   • Updated RLS helper functions supporting linked organizations & super admins
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SUBSCRIPTION ENTITLEMENT & OWNER METADATA ON ORGANIZATIONS
-- ----------------------------------------------------------------------------
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'active'
    CHECK (subscription_status IN ('active', 'expired', 'suspended', 'pending_payment')),
  ADD COLUMN IF NOT EXISTS subscription_plan TEXT NOT NULL DEFAULT 'Velo OMS Pro',
  ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days');

-- Sync subscription_plan with existing plan column for existing rows
UPDATE organizations
SET subscription_plan = COALESCE(NULLIF(subscription_plan, ''), plan, 'Velo OMS Pro')
WHERE subscription_plan IS NULL OR subscription_plan = '';

-- ----------------------------------------------------------------------------
-- 2. USER PROFILES & SUPER ADMIN REGISTRY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. MANY-TO-MANY USER <-> BUSINESS MEMBERSHIPS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_business_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff')),
  linked_method TEXT NOT NULL DEFAULT 'primary' CHECK (linked_method IN ('primary', 'created', 'credential_link')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, shop_id)
);

-- ----------------------------------------------------------------------------
-- 4. IDEMPOTENT BACKFILL FOR EXISTING BUSINESS OWNERS & STAFF
--    Ensures zero existing accounts lose access upon migration.
-- ----------------------------------------------------------------------------
INSERT INTO user_business_memberships (user_id, shop_id, role, linked_method)
SELECT
  o.owner_user_id,
  o.id,
  'owner',
  'primary'
FROM organizations o
WHERE o.owner_user_id IS NOT NULL
ON CONFLICT (user_id, shop_id) DO NOTHING;

INSERT INTO user_business_memberships (user_id, shop_id, role, linked_method)
SELECT
  sm.auth_user_id,
  sm.organization_id,
  CASE WHEN sm.role = 'Admin' THEN 'owner' ELSE 'staff' END,
  'primary'
FROM staff_members sm
WHERE sm.auth_user_id IS NOT NULL
  AND sm.is_active = TRUE
ON CONFLICT (user_id, shop_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. RLS HELPER FUNCTIONS (SUPER ADMIN + MULTI-ORG TENANT SCOPING)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'is_super_admin')::boolean, FALSE)
    OR EXISTS (
      SELECT 1
      FROM user_profiles up
      WHERE up.user_id = auth.uid()
        AND up.is_super_admin = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION public.current_user_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM organizations WHERE public.is_super_admin()
  UNION
  SELECT shop_id
  FROM user_business_memberships
  WHERE user_id = auth.uid()
  UNION
  SELECT organization_id
  FROM staff_members
  WHERE auth_user_id = auth.uid() AND is_active = TRUE;
$$;

-- ----------------------------------------------------------------------------
-- 6. ROW-LEVEL SECURITY POLICIES FOR PROFILES & MEMBERSHIPS
-- ----------------------------------------------------------------------------
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_profiles_self_or_admin ON user_profiles;
CREATE POLICY user_profiles_self_or_admin ON user_profiles
  FOR SELECT
  USING (user_id = auth.uid() OR public.is_super_admin());

ALTER TABLE user_business_memberships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS memberships_self_or_admin_select ON user_business_memberships;
CREATE POLICY memberships_self_or_admin_select ON user_business_memberships
  FOR SELECT
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS memberships_admin_manage ON user_business_memberships;
CREATE POLICY memberships_admin_manage ON user_business_memberships
  FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 7. INDEXES & POSTGREST ROLE GRANTS
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_memberships_user_id ON user_business_memberships (user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_shop_id ON user_business_memberships (shop_id);
CREATE INDEX IF NOT EXISTS idx_orgs_subscription_status ON organizations (subscription_status);
CREATE INDEX IF NOT EXISTS idx_orgs_subscription_expires ON organizations (subscription_expires_at);

GRANT ALL PRIVILEGES ON TABLE user_profiles, user_business_memberships TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE user_profiles, user_business_memberships TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_org_ids() TO anon, authenticated, service_role;
