import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import {
  isSuperAdminEmail,
  mergeMemberships,
  type LinkedMethod,
  type MembershipRole,
  type OrganizationEntitlement,
  type SubscriptionStatus,
} from "@/lib/auth-org";
import {
  deriveDisplayName,
  VELO_SESSION_COOKIE,
  verifyLocalSessionToken,
} from "@/lib/local-auth";
import { createSupabaseAdminClient, createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { listDemoEntitlements } from "@/lib/velo-admin-demo-store";

export interface AuthenticatedWorkspaceUser {
  id: string;
  email: string;
  fullName: string;
  providers: string[];
  isSuperAdmin: boolean;
}

interface OrgRow {
  id: string;
  name: string;
  plan?: string | null;
  subscription_plan?: string | null;
  subscription_status?: string | null;
  subscription_expires_at?: string | null;
  city?: string | null;
  br_number?: string | null;
  monthly_order_limit?: number | null;
  messages_sent_this_month?: number | null;
}

function normalizeStatus(raw: string | null | undefined): SubscriptionStatus {
  if (raw === "active" || raw === "expired" || raw === "suspended" || raw === "pending_payment") {
    return raw;
  }
  return "active";
}

function normalizeRole(raw: string | null | undefined): MembershipRole {
  return raw === "staff" ? "staff" : "owner";
}

function normalizeLinkedMethod(raw: string | null | undefined): LinkedMethod {
  if (raw === "created" || raw === "credential_link") return raw;
  return "primary";
}

function mapOrgRowToEntitlement(
  org: OrgRow,
  role: MembershipRole,
  linkedMethod: LinkedMethod
): OrganizationEntitlement {
  return {
    shopId: org.id,
    name: org.name,
    plan: org.subscription_plan || org.plan || "Velo OMS Pro",
    subscriptionStatus: normalizeStatus(org.subscription_status),
    subscriptionExpiresAt: org.subscription_expires_at ?? null,
    role,
    linkedMethod,
    city: org.city ?? undefined,
    brNumber: org.br_number ?? undefined,
    monthlyOrderLimit: org.monthly_order_limit ?? undefined,
    messagesSentThisMonth: org.messages_sent_this_month ?? undefined,
  };
}

export function extractAuthProviders(user: User): string[] {
  const providers = new Set<string>();
  const appMetaProviders = user.app_metadata?.providers;
  if (Array.isArray(appMetaProviders)) {
    for (const p of appMetaProviders) {
      if (typeof p === "string" && p) providers.add(p);
    }
  }
  if (typeof user.app_metadata?.provider === "string" && user.app_metadata.provider) {
    providers.add(user.app_metadata.provider);
  }
  if (Array.isArray(user.identities)) {
    for (const identity of user.identities) {
      if (identity?.provider) providers.add(identity.provider);
    }
  }
  if (providers.size === 0) providers.add("email");
  return Array.from(providers);
}

/**
 * Checks whether a Supabase user holds Super Admin privileges via:
 * 1. JWT app_metadata.is_super_admin === true
 * 2. SUPER_ADMIN_EMAILS / VELO_ADMIN_EMAIL environment variable (defaults to admin@gmail.com)
 * 3. user_profiles.is_super_admin === true
 */
export async function checkUserIsSuperAdmin(
  user: User,
  client: SupabaseClient
): Promise<boolean> {
  if (user.app_metadata?.is_super_admin === true) return true;
  if (isSuperAdminEmail(user.email)) return true;

  const { data } = await client
    .from("user_profiles")
    .select("is_super_admin")
    .eq("user_id", user.id)
    .maybeSingle();

  return Boolean(data?.is_super_admin);
}

/**
 * Fetches all organizations linked to a user via `user_business_memberships`,
 * plus graceful fallback to `organizations.owner_user_id` and `staff_members`
 * so legacy accounts never lose access.
 */
export async function fetchUserOrganizationEntitlements(
  userId: string,
  client: SupabaseClient
): Promise<OrganizationEntitlement[]> {
  let entitlements: OrganizationEntitlement[] = [];

  const { data: membershipRows } = await client
    .from("user_business_memberships")
    .select(
      `
      shop_id,
      role,
      linked_method,
      organizations (
        id,
        name,
        plan,
        subscription_plan,
        subscription_status,
        subscription_expires_at,
        city,
        br_number,
        monthly_order_limit,
        messages_sent_this_month
      )
    `
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (Array.isArray(membershipRows)) {
    const mapped: OrganizationEntitlement[] = [];
    for (const row of membershipRows) {
      const orgRaw = Array.isArray(row.organizations) ? row.organizations[0] : row.organizations;
      if (!orgRaw || typeof orgRaw !== "object" || !("id" in orgRaw)) continue;
      mapped.push(
        mapOrgRowToEntitlement(
          orgRaw as OrgRow,
          normalizeRole(row.role),
          normalizeLinkedMethod(row.linked_method)
        )
      );
    }
    entitlements = mergeMemberships(entitlements, mapped);
  }

  const { data: ownedOrgs } = await client
    .from("organizations")
    .select(
      "id, name, plan, subscription_plan, subscription_status, subscription_expires_at, city, br_number, monthly_order_limit, messages_sent_this_month"
    )
    .eq("owner_user_id", userId);

  if (Array.isArray(ownedOrgs) && ownedOrgs.length > 0) {
    entitlements = mergeMemberships(
      entitlements,
      ownedOrgs.map((org) => mapOrgRowToEntitlement(org as OrgRow, "owner", "primary"))
    );
  }

  const { data: staffRows } = await client
    .from("staff_members")
    .select(
      `
      role,
      organizations (
        id,
        name,
        plan,
        subscription_plan,
        subscription_status,
        subscription_expires_at,
        city,
        br_number,
        monthly_order_limit,
        messages_sent_this_month
      )
    `
    )
    .eq("auth_user_id", userId)
    .eq("is_active", true);

  if (Array.isArray(staffRows) && staffRows.length > 0) {
    const mapped: OrganizationEntitlement[] = [];
    for (const row of staffRows) {
      const orgRaw = Array.isArray(row.organizations) ? row.organizations[0] : row.organizations;
      if (!orgRaw || typeof orgRaw !== "object" || !("id" in orgRaw)) continue;
      mapped.push(
        mapOrgRowToEntitlement(
          orgRaw as OrgRow,
          row.role === "Admin" ? "owner" : "staff",
          "primary"
        )
      );
    }
    entitlements = mergeMemberships(entitlements, mapped);
  }

  return entitlements;
}

/**
 * Resolves the current authenticated user, super admin status, and linked organizations
 * for API Route Handlers and Server Components (checking both signed Velo session cookie
 * and Supabase SSR session).
 */
export async function getServerAuthContext(): Promise<{
  configured: boolean;
  user: AuthenticatedWorkspaceUser | null;
  memberships: OrganizationEntitlement[];
}> {
  const configured = isSupabaseConfigured();

  // 1. Check signed Velo session cookie (supports admin@gmail.com and local provisioned users)
  const cookieStore = await cookies();
  const localToken = cookieStore.get(VELO_SESSION_COOKIE)?.value;
  const localSession = await verifyLocalSessionToken(localToken);

  if (localSession) {
    let memberships: OrganizationEntitlement[] = [];
    if (configured) {
      const adminDb = createSupabaseAdminClient();
      if (adminDb) {
        if (localSession.isSuperAdmin) {
          const { data: allOrgs } = await adminDb
            .from("organizations")
            .select(
              "id, name, plan, subscription_plan, subscription_status, subscription_expires_at, city, br_number, monthly_order_limit, messages_sent_this_month"
            )
            .order("created_at", { ascending: false })
            .limit(50);
          if (Array.isArray(allOrgs) && allOrgs.length > 0) {
            memberships = allOrgs.map((org) =>
              mapOrgRowToEntitlement(org as OrgRow, "owner", "primary")
            );
          }
        } else {
          memberships = await fetchUserOrganizationEntitlements(localSession.id, adminDb);
        }
      }
    }

    if (memberships.length === 0) {
      if (localSession.veloBusinessName) {
        memberships = [
          {
            shopId: localSession.shopIds?.[0] || localSession.veloWorkspaceId || `velo-org-${localSession.id}`,
            name: localSession.veloBusinessName,
            plan: "Velo OMS Pro",
            subscriptionStatus: "active",
            subscriptionExpiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
            role: "owner",
            linkedMethod: "primary",
            city: "Colombo",
            monthlyOrderLimit: 2500,
            messagesSentThisMonth: 129,
          },
        ];
      } else {
        memberships = listDemoEntitlements(localSession.email, localSession.isSuperAdmin);
      }
    }

    return {
      configured,
      user: {
        id: localSession.id,
        email: localSession.email,
        fullName: deriveDisplayName(localSession.fullName, localSession.email),
        providers: localSession.providers,
        isSuperAdmin: localSession.isSuperAdmin,
      },
      memberships,
    };
  }

  // 2. Check Supabase SSR session when configured
  if (!configured) {
    return { configured: false, user: null, memberships: [] };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { configured: false, user: null, memberships: [] };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { configured: true, user: null, memberships: [] };
  }

  const adminOrUserClient = createSupabaseAdminClient() ?? supabase;
  const isSuperAdmin = await checkUserIsSuperAdmin(user, adminOrUserClient);
  let memberships = await fetchUserOrganizationEntitlements(user.id, adminOrUserClient);

  if (isSuperAdmin && memberships.length === 0) {
    const { data: allOrgs } = await adminOrUserClient
      .from("organizations")
      .select(
        "id, name, plan, subscription_plan, subscription_status, subscription_expires_at, city, br_number, monthly_order_limit, messages_sent_this_month"
      )
      .order("created_at", { ascending: false })
      .limit(50);
    if (Array.isArray(allOrgs) && allOrgs.length > 0) {
      memberships = allOrgs.map((org) =>
        mapOrgRowToEntitlement(org as OrgRow, "owner", "primary")
      );
    }
  }

  const fullName = deriveDisplayName(
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
      (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
      null,
    user.email
  );

  return {
    configured: true,
    user: {
      id: user.id,
      email: user.email || "",
      fullName,
      providers: extractAuthProviders(user),
      isSuperAdmin,
    },
    memberships,
  };
}

/**
 * Strictly enforces Super Admin authorization on `/api/velo-admin/*` endpoints.
 */
export async function requireSuperAdmin() {
  const ctx = await getServerAuthContext();

  if (!ctx.user) {
    return { ok: false as const, status: 401, error: "Authentication required" };
  }

  if (!ctx.user.isSuperAdmin) {
    return { ok: false as const, status: 403, error: "Super Admin access required" };
  }

  return {
    ok: true as const,
    mode: ctx.configured ? ("live" as const) : ("demo" as const),
    user: ctx.user,
  };
}
