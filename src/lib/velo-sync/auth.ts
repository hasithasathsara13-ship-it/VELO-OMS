import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { encryptToken } from "@/lib/velo-sync/service";
import { deriveDisplayName } from "@/lib/local-auth";

export interface VeloAiCustomerAuthResult {
  veloUserId: string;
  email: string;
  fullName: string;
  accessToken: string;
  refreshToken?: string;
  workspaceId: string;
  businessName: string;
  city: string;
  phone?: string;
}

export function isVeloAiSupabaseConfigured(): boolean {
  return Boolean(process.env.VELO_AI_SUPABASE_URL && process.env.VELO_AI_SUPABASE_ANON_KEY);
}

/**
 * Verifies an existing Velo.ai WhatsApp Bot customer's email + password against
 * Velo.ai's Supabase Auth project (`VELO_AI_SUPABASE_URL`) and resolves their
 * live Velo.ai business/shop profile using Velo.ai's RLS-scoped session.
 */
export async function authenticateWithVeloAi(
  email: string,
  password: string
): Promise<VeloAiCustomerAuthResult | null> {
  const veloUrl = process.env.VELO_AI_SUPABASE_URL;
  const veloAnon = process.env.VELO_AI_SUPABASE_ANON_KEY;
  if (!veloUrl || !veloAnon) return null;

  const veloClient = createClient(veloUrl, veloAnon, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await veloClient.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error || !data.user || !data.session) {
    return null;
  }

  const user = data.user;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const fullName = deriveDisplayName(
    (typeof meta.full_name === "string" && meta.full_name) ||
      (typeof meta.name === "string" && meta.name) ||
      null,
    user.email
  );

  let workspaceId =
    (typeof meta.workspace_id === "string" && meta.workspace_id) ||
    (typeof meta.shop_id === "string" && meta.shop_id) ||
    user.id;
  let businessName =
    (typeof meta.business_name === "string" && meta.business_name) ||
    (typeof meta.workspace_name === "string" && meta.workspace_name) ||
    "";
  let city = "Colombo";
  let phone: string | undefined;

  // Match Velo.ai's exact shopResolver strategy: businesses(owner_user_id=user.id) -> shops(id=user.id) -> shops(limit 1)
  try {
    const { data: biz } = await veloClient
      .from("businesses")
      .select("*")
      .eq("owner_user_id", user.id)
      .maybeSingle();

    if (biz && typeof biz === "object") {
      const b = biz as Record<string, unknown>;
      if (typeof b.id === "string") workspaceId = b.id;
      const bName =
        (typeof b.business_name === "string" && b.business_name.trim()) ||
        (typeof b.name === "string" && b.name.trim()) ||
        "";
      if (bName) businessName = bName;
      if (typeof b.courier_pickup_address === "string" && b.courier_pickup_address) {
        city = b.courier_pickup_address.split(",").pop()?.trim() || "Colombo";
      }
      const bPhone =
        (typeof b.courier_pickup_phone === "string" && b.courier_pickup_phone) ||
        (typeof b.whatsapp_number === "string" && b.whatsapp_number) ||
        undefined;
      if (bPhone) phone = bPhone;
    }
  } catch {
    // ignore and try shops fallback
  }

  if (!businessName) {
    try {
      const { data: shopById } = await veloClient
        .from("shops")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      let shopRow = shopById as Record<string, unknown> | null;
      if (!shopRow) {
        const { data: shopList } = await veloClient.from("shops").select("*").limit(1);
        if (Array.isArray(shopList) && shopList[0]) {
          shopRow = shopList[0] as Record<string, unknown>;
        }
      }

      if (shopRow) {
        if (typeof shopRow.id === "string") workspaceId = shopRow.id;
        const sName =
          (typeof shopRow.business_name === "string" && shopRow.business_name) ||
          (typeof shopRow.shop_name === "string" && shopRow.shop_name) ||
          (typeof shopRow.name === "string" && shopRow.name) ||
          "";
        if (sName) businessName = sName;
        if (typeof shopRow.city === "string" && shopRow.city) city = shopRow.city;
        if (typeof shopRow.phone === "string" && shopRow.phone) phone = shopRow.phone;
      }
    } catch {
      // ignore if shops table is absent
    }
  }

  if (!businessName) {
    businessName = `${fullName}'s Store`;
  }

  return {
    veloUserId: user.id,
    email: (user.email || email).trim().toLowerCase(),
    fullName,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    workspaceId,
    businessName,
    city,
    phone,
  };
}

/**
 * Ensures an authenticated Velo.ai customer has a corresponding OMS Auth user,
 * Organization, default Branch, membership, and encrypted `velo_integrations` row
 * inside the Velo OMS Supabase database.
 */
export async function provisionVeloAiCustomerInOms(
  veloCustomer: VeloAiCustomerAuthResult,
  password: string,
  adminDb: SupabaseClient
): Promise<{ omsUserId: string; organizationId: string | null }> {
  let omsUserId = `velo-${veloCustomer.veloUserId}`;
  let organizationId: string | null = null;

  try {
    // 1. Find or create OMS auth user so RLS & Supabase Auth stay in sync
    const { data: listData } = await adminDb.auth.admin.listUsers({ perPage: 1000 });
    let omsUser = (listData?.users ?? []).find(
      (u) => u.email?.toLowerCase() === veloCustomer.email
    );

    if (!omsUser) {
      const { data: created } = await adminDb.auth.admin.createUser({
        email: veloCustomer.email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: veloCustomer.fullName,
          velo_user_id: veloCustomer.veloUserId,
          velo_workspace_id: veloCustomer.workspaceId,
        },
      });
      omsUser = created?.user ?? undefined;
    }

    if (omsUser) {
      omsUserId = omsUser.id;
      await adminDb
        .from("user_profiles")
        .upsert(
          {
            user_id: omsUser.id,
            email: veloCustomer.email,
            full_name: veloCustomer.fullName,
            is_super_admin: false,
          },
          { onConflict: "user_id" }
        )
        .then(() => null);
    }

    // 2. Check if this Velo.ai workspace is already linked to an OMS organization
    const { data: existingInteg } = await adminDb
      .from("velo_integrations")
      .select("organization_id")
      .eq("velo_email", veloCustomer.email)
      .maybeSingle();

    if (existingInteg?.organization_id) {
      organizationId = existingInteg.organization_id as string;
    } else if (omsUser) {
      // Check if user already owns an org
      const { data: existingOrg } = await adminDb
        .from("organizations")
        .select("id")
        .eq("email", veloCustomer.email)
        .limit(1)
        .maybeSingle();

      if (existingOrg?.id) {
        organizationId = existingOrg.id as string;
      } else {
        // Create Organization for this Velo.ai customer
        const { data: createdOrg } = await adminDb
          .from("organizations")
          .insert({
            name: veloCustomer.businessName,
            email: veloCustomer.email,
            phone: veloCustomer.phone || null,
            city: veloCustomer.city || "Colombo",
            plan: "Velo OMS Pro",
          })
          .select("id")
          .single();

        if (createdOrg?.id) {
          organizationId = createdOrg.id as string;

          // Update optional 003 columns if present
          await adminDb
            .from("organizations")
            .update({
              owner_user_id: omsUser.id,
              subscription_status: "active",
              subscription_plan: "Velo OMS Pro",
              subscription_expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
            })
            .eq("id", organizationId)
            .then(() => null);

          // Create default branch Main BR1
          await adminDb
            .from("branches")
            .insert({
              organization_id: organizationId,
              name: "Main BR1",
              code: "BR1",
              city: veloCustomer.city || "Colombo",
              is_default: true,
            })
            .then(() => null);

          // Create staff_members Admin entry
          await adminDb
            .from("staff_members")
            .insert({
              organization_id: organizationId,
              auth_user_id: omsUser.id,
              full_name: veloCustomer.fullName,
              email: veloCustomer.email,
              role: "Admin",
              is_active: true,
            })
            .then(() => null);
        }
      }
    }

    // 3. Ensure user_business_memberships + velo_integrations rows are up to date
    if (organizationId && omsUser) {
      await adminDb
        .from("user_business_memberships")
        .upsert(
          {
            user_id: omsUser.id,
            shop_id: organizationId,
            role: "owner",
            linked_method: "primary",
          },
          { onConflict: "user_id,shop_id" }
        )
        .then(() => null);
    }

    if (organizationId) {
      await adminDb
        .from("velo_integrations")
        .upsert(
          {
            organization_id: organizationId,
            velo_email: veloCustomer.email,
            velo_user_id: veloCustomer.veloUserId,
            workspace_id: veloCustomer.workspaceId,
            workspace_name: veloCustomer.businessName,
            encrypted_access_token: encryptToken(veloCustomer.accessToken),
            encrypted_refresh_token: veloCustomer.refreshToken
              ? encryptToken(veloCustomer.refreshToken)
              : null,
            is_connected: true,
            last_synced_at: new Date().toISOString(),
          },
          { onConflict: "organization_id" }
        )
        .then(() => null);
    }
  } catch {
    // Gracefully fall back to session-backed workspace if DB provisioning encounters schema mismatch
  }

  return { omsUserId, organizationId };
}
