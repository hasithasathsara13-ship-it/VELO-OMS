export type SubscriptionStatus = "active" | "expired" | "suspended" | "pending_payment";
export type MembershipRole = "owner" | "staff";
export type LinkedMethod = "primary" | "created" | "credential_link";
export type SubscriptionDisplayBadge =
  | "Active"
  | "Expiring Soon"
  | "Expired"
  | "Suspended"
  | "Pending Payment";
export type DaysRemainingTone = "green" | "amber" | "red";

export interface OrganizationEntitlement {
  shopId: string;
  name: string;
  plan: string;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  role: MembershipRole;
  linkedMethod: LinkedMethod;
  city?: string;
  brNumber?: string;
  monthlyOrderLimit?: number;
  messagesSentThisMonth?: number;
}

export interface SubscriptionDisplayInfo {
  label: SubscriptionDisplayBadge;
  daysRemaining: number;
  tone: DaysRemainingTone;
  isAccessible: boolean;
}

export interface MerchantAccessDecision {
  allowed: boolean;
  reason: "unauthenticated" | "super_admin" | "active_subscription" | "subscription_expired";
  redirectTo?: "/login" | "/subscription-expired";
  activeShopIds: string[];
}

export const ACTIVE_SHOP_COOKIE = "velo_active_shop_id";
export const MS_PER_DAY = 86_400_000;

export const PROTECTED_MERCHANT_ROUTES = [
  "/dashboard",
  "/messages",
  "/orders",
  "/draft-orders",
  "/delivery",
  "/invoices",
  "/products",
  "/categories",
  "/inventory",
  "/profit-and-loss",
  "/reports",
  "/customers",
  "/suppliers",
  "/bank-accounts",
  "/calendar",
  "/reservations",
  "/integrations",
  "/settings",
] as const;

export const SUPER_ADMIN_ROUTE = "/velo-admin";

/**
 * Computes exact days remaining until subscription expiry.
 * Matches: Math.max(0, Math.ceil((expiresAt - now) / 86400000))
 */
export function calculateDaysRemaining(
  expiresAt: string | Date | null | undefined,
  now: Date = new Date()
): number {
  if (!expiresAt) return 0;
  const expiresMs = expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(expiresAt);
  if (Number.isNaN(expiresMs)) return 0;
  return Math.max(0, Math.ceil((expiresMs - now.getTime()) / MS_PER_DAY));
}

/**
 * Returns true strictly when subscription_status is 'active' AND subscription_expires_at > now.
 */
export function isOrganizationAccessActive(
  entitlement: Pick<OrganizationEntitlement, "subscriptionStatus" | "subscriptionExpiresAt">,
  now: Date = new Date()
): boolean {
  if (entitlement.subscriptionStatus !== "active") return false;
  if (!entitlement.subscriptionExpiresAt) return false;
  const expiresMs = Date.parse(entitlement.subscriptionExpiresAt);
  if (Number.isNaN(expiresMs)) return false;
  return expiresMs > now.getTime();
}

/**
 * Computes badge label, exact days remaining, color tone (green >7d, amber 1-7d, red 0d),
 * and accessibility state for UI rendering in both the Sidebar and Super Admin table.
 */
export function getSubscriptionDisplayStatus(
  entitlement: Pick<OrganizationEntitlement, "subscriptionStatus" | "subscriptionExpiresAt">,
  now: Date = new Date()
): SubscriptionDisplayInfo {
  const daysRemaining = calculateDaysRemaining(entitlement.subscriptionExpiresAt, now);

  if (entitlement.subscriptionStatus === "suspended") {
    return {
      label: "Suspended",
      daysRemaining,
      tone: "red",
      isAccessible: false,
    };
  }

  if (entitlement.subscriptionStatus === "pending_payment") {
    return {
      label: "Pending Payment",
      daysRemaining: 0,
      tone: "amber",
      isAccessible: false,
    };
  }

  if (entitlement.subscriptionStatus === "expired" || !isOrganizationAccessActive(entitlement, now)) {
    return {
      label: "Expired",
      daysRemaining: 0,
      tone: "red",
      isAccessible: false,
    };
  }

  if (daysRemaining <= 7) {
    return {
      label: "Expiring Soon",
      daysRemaining,
      tone: "amber",
      isAccessible: true,
    };
  }

  return {
    label: "Active",
    daysRemaining,
    tone: "green",
    isAccessible: true,
  };
}

/**
 * Evaluates whether a request to a merchant route is allowed or must redirect
 * to /login or /subscription-expired.
 */
export function evaluateMerchantAccess(params: {
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  memberships: OrganizationEntitlement[];
  now?: Date;
}): MerchantAccessDecision {
  const now = params.now ?? new Date();

  if (!params.isAuthenticated) {
    return {
      allowed: false,
      reason: "unauthenticated",
      redirectTo: "/login",
      activeShopIds: [],
    };
  }

  const activeShopIds = params.memberships
    .filter((m) => isOrganizationAccessActive(m, now))
    .map((m) => m.shopId);

  if (params.isSuperAdmin) {
    return {
      allowed: true,
      reason: "super_admin",
      activeShopIds,
    };
  }

  if (activeShopIds.length > 0) {
    return {
      allowed: true,
      reason: "active_subscription",
      activeShopIds,
    };
  }

  return {
    allowed: false,
    reason: "subscription_expired",
    redirectTo: "/subscription-expired",
    activeShopIds: [],
  };
}

/**
 * Resolves the active organization for a multi-organization user:
 * 1. If preferredShopId matches an active membership, select it.
 * 2. Otherwise fall back to the first active membership (preferring primary -> owner -> first).
 * 3. If no memberships are active (e.g. Super Admin or expired screen), honor preferredShopId if present, else first membership.
 */
export function resolveActiveOrganization(
  memberships: OrganizationEntitlement[],
  preferredShopId: string | null | undefined,
  now: Date = new Date()
): OrganizationEntitlement | null {
  if (memberships.length === 0) return null;

  const preferred = preferredShopId
    ? memberships.find((m) => m.shopId === preferredShopId) ?? null
    : null;

  if (preferred && isOrganizationAccessActive(preferred, now)) {
    return preferred;
  }

  const activeMemberships = memberships.filter((m) => isOrganizationAccessActive(m, now));
  if (activeMemberships.length > 0) {
    const primaryActive = activeMemberships.find((m) => m.linkedMethod === "primary");
    if (primaryActive) return primaryActive;
    const ownerActive = activeMemberships.find((m) => m.role === "owner");
    if (ownerActive) return ownerActive;
    return activeMemberships[0];
  }

  return preferred ?? memberships[0];
}

/**
 * Deduplicates and merges newly linked or created memberships into the user's current list by shopId.
 */
export function mergeMemberships(
  existing: OrganizationEntitlement[],
  incoming: OrganizationEntitlement[]
): OrganizationEntitlement[] {
  const byShopId = new Map<string, OrganizationEntitlement>();
  for (const item of existing) {
    byShopId.set(item.shopId, item);
  }
  for (const item of incoming) {
    const prev = byShopId.get(item.shopId);
    byShopId.set(item.shopId, prev ? { ...prev, ...item } : item);
  }
  return Array.from(byShopId.values());
}

/**
 * Extends a subscription expiry date by `addDays`.
 * If the current expiry is in the future, extends from current expiry; otherwise extends from `now`.
 */
export function computeExtendedExpiry(
  currentExpiresAt: string | Date | null | undefined,
  addDays: number,
  now: Date = new Date()
): string {
  const parsedCurrent =
    currentExpiresAt instanceof Date
      ? currentExpiresAt.getTime()
      : currentExpiresAt
        ? Date.parse(currentExpiresAt)
        : Number.NaN;

  const baseMs =
    !Number.isNaN(parsedCurrent) && parsedCurrent > now.getTime()
      ? parsedCurrent
      : now.getTime();

  return new Date(baseMs + addDays * MS_PER_DAY).toISOString();
}

export function isProtectedMerchantPath(pathname: string): boolean {
  return PROTECTED_MERCHANT_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

export function isSuperAdminPath(pathname: string): boolean {
  return pathname === SUPER_ADMIN_ROUTE || pathname.startsWith(`${SUPER_ADMIN_ROUTE}/`);
}

export function isSuperAdminEmail(
  email: string | null | undefined,
  envList: string | undefined = process.env.SUPER_ADMIN_EMAILS
): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const configuredAdmin = (process.env.VELO_ADMIN_EMAIL || "admin@gmail.com").trim().toLowerCase();
  if (normalized === configuredAdmin) return true;
  if (!envList) return false;
  return envList
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

export function sanitizeRedirectPath(nextPath: string | null | undefined, fallback = "/dashboard"): string {
  if (!nextPath || !nextPath.startsWith("/") || nextPath.startsWith("//")) {
    return fallback;
  }
  return nextPath;
}
