import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateDaysRemaining,
  computeExtendedExpiry,
  evaluateMerchantAccess,
  getSubscriptionDisplayStatus,
  isOrganizationAccessActive,
  isProtectedMerchantPath,
  isSuperAdminPath,
  mergeMemberships,
  MS_PER_DAY,
  resolveActiveOrganization,
  sanitizeRedirectPath,
  type OrganizationEntitlement,
} from "../src/lib/auth-org.ts";
import {
  deriveDisplayName,
  isMatchingAdminCredentials,
  signLocalSessionToken,
  verifyLocalSessionToken,
} from "../src/lib/local-auth.ts";

const NOW = new Date("2026-12-12T12:00:00.000Z");

function daysFromNow(days: number): string {
  return new Date(NOW.getTime() + days * MS_PER_DAY).toISOString();
}

function makeOrg(overrides: Partial<OrganizationEntitlement>): OrganizationEntitlement {
  return {
    shopId: "shop-default",
    name: "Default Store",
    plan: "Velo OMS Pro",
    subscriptionStatus: "active",
    subscriptionExpiresAt: daysFromNow(30),
    role: "owner",
    linkedMethod: "primary",
    ...overrides,
  };
}

test("calculateDaysRemaining computes exact ceiling days and clamps at 0", () => {
  assert.equal(calculateDaysRemaining(daysFromNow(30), NOW), 30);
  assert.equal(calculateDaysRemaining(daysFromNow(7.2), NOW), 8);
  assert.equal(calculateDaysRemaining(daysFromNow(0.1), NOW), 1);
  assert.equal(calculateDaysRemaining(daysFromNow(0), NOW), 0);
  assert.equal(calculateDaysRemaining(daysFromNow(-5), NOW), 0);
  assert.equal(calculateDaysRemaining(null, NOW), 0);
  assert.equal(calculateDaysRemaining("not-a-date", NOW), 0);
});

test("expiration gating distinguishes active, expiring soon, expired, suspended, and pending_payment", () => {
  const healthy = makeOrg({ subscriptionStatus: "active", subscriptionExpiresAt: daysFromNow(25) });
  assert.equal(isOrganizationAccessActive(healthy, NOW), true);
  assert.deepEqual(getSubscriptionDisplayStatus(healthy, NOW), {
    label: "Active",
    daysRemaining: 25,
    tone: "green",
    isAccessible: true,
  });

  const expiringSoon = makeOrg({
    subscriptionStatus: "active",
    subscriptionExpiresAt: daysFromNow(5),
  });
  assert.equal(isOrganizationAccessActive(expiringSoon, NOW), true);
  assert.deepEqual(getSubscriptionDisplayStatus(expiringSoon, NOW), {
    label: "Expiring Soon",
    daysRemaining: 5,
    tone: "amber",
    isAccessible: true,
  });

  // Active status flag in DB, but timestamp is in the past => must be gated as Expired
  const pastDueActive = makeOrg({
    subscriptionStatus: "active",
    subscriptionExpiresAt: daysFromNow(-1),
  });
  assert.equal(isOrganizationAccessActive(pastDueActive, NOW), false);
  assert.deepEqual(getSubscriptionDisplayStatus(pastDueActive, NOW), {
    label: "Expired",
    daysRemaining: 0,
    tone: "red",
    isAccessible: false,
  });

  // Explicitly expired
  const expired = makeOrg({
    subscriptionStatus: "expired",
    subscriptionExpiresAt: daysFromNow(-10),
  });
  assert.equal(isOrganizationAccessActive(expired, NOW), false);
  assert.equal(getSubscriptionDisplayStatus(expired, NOW).label, "Expired");

  // Suspended even when expiry date is in the future => must be blocked
  const suspended = makeOrg({
    subscriptionStatus: "suspended",
    subscriptionExpiresAt: daysFromNow(20),
  });
  assert.equal(isOrganizationAccessActive(suspended, NOW), false);
  assert.deepEqual(getSubscriptionDisplayStatus(suspended, NOW), {
    label: "Suspended",
    daysRemaining: 20,
    tone: "red",
    isAccessible: false,
  });

  // Pending payment
  const pending = makeOrg({
    subscriptionStatus: "pending_payment",
    subscriptionExpiresAt: null,
  });
  assert.equal(isOrganizationAccessActive(pending, NOW), false);
  assert.equal(getSubscriptionDisplayStatus(pending, NOW).label, "Pending Payment");
});

test("evaluateMerchantAccess enforces login, super admin bypass, and subscription expiry redirect", () => {
  const unauth = evaluateMerchantAccess({
    isAuthenticated: false,
    isSuperAdmin: false,
    memberships: [],
    now: NOW,
  });
  assert.equal(unauth.allowed, false);
  assert.equal(unauth.redirectTo, "/login");

  const expiredOrg = makeOrg({
    shopId: "shop-exp",
    subscriptionStatus: "expired",
    subscriptionExpiresAt: daysFromNow(-2),
  });
  const suspendedOrg = makeOrg({
    shopId: "shop-sus",
    subscriptionStatus: "suspended",
    subscriptionExpiresAt: daysFromNow(15),
  });
  const activeOrg = makeOrg({
    shopId: "shop-ok",
    subscriptionStatus: "active",
    subscriptionExpiresAt: daysFromNow(14),
  });

  // Super Admin is allowed even when linked orgs are all expired
  const superAdminDecision = evaluateMerchantAccess({
    isAuthenticated: true,
    isSuperAdmin: true,
    memberships: [expiredOrg],
    now: NOW,
  });
  assert.equal(superAdminDecision.allowed, true);
  assert.equal(superAdminDecision.reason, "super_admin");

  // Merchant whose linked orgs are all expired/suspended -> /subscription-expired
  const blockedMerchant = evaluateMerchantAccess({
    isAuthenticated: true,
    isSuperAdmin: false,
    memberships: [expiredOrg, suspendedOrg],
    now: NOW,
  });
  assert.equal(blockedMerchant.allowed, false);
  assert.equal(blockedMerchant.redirectTo, "/subscription-expired");

  // Merchant with at least one active linked org -> allowed
  const allowedMerchant = evaluateMerchantAccess({
    isAuthenticated: true,
    isSuperAdmin: false,
    memberships: [expiredOrg, activeOrg],
    now: NOW,
  });
  assert.equal(allowedMerchant.allowed, true);
  assert.deepEqual(allowedMerchant.activeShopIds, ["shop-ok"]);
});

test("resolveActiveOrganization handles multi-org switching and active shop_id fallback", () => {
  const primaryActive = makeOrg({
    shopId: "shop-primary",
    name: "Primary Store",
    linkedMethod: "primary",
    subscriptionStatus: "active",
    subscriptionExpiresAt: daysFromNow(20),
  });
  const linkedActive = makeOrg({
    shopId: "shop-linked-2",
    name: "Second Linked Store",
    linkedMethod: "credential_link",
    subscriptionStatus: "active",
    subscriptionExpiresAt: daysFromNow(10),
  });
  const linkedExpired = makeOrg({
    shopId: "shop-linked-expired",
    name: "Expired Store",
    linkedMethod: "credential_link",
    subscriptionStatus: "expired",
    subscriptionExpiresAt: daysFromNow(-3),
  });

  const memberships = [linkedExpired, linkedActive, primaryActive];

  // Honors preferred shop_id when switching to another active organization
  assert.equal(
    resolveActiveOrganization(memberships, "shop-linked-2", NOW)?.shopId,
    "shop-linked-2"
  );

  // Falls back to active primary org when preferred shop_id is expired
  assert.equal(
    resolveActiveOrganization(memberships, "shop-linked-expired", NOW)?.shopId,
    "shop-primary"
  );

  // Falls back to active primary org when preferred shop_id does not exist
  assert.equal(
    resolveActiveOrganization(memberships, "non-existent-shop", NOW)?.shopId,
    "shop-primary"
  );

  // When all orgs are expired, falls back gracefully without returning null
  assert.equal(
    resolveActiveOrganization([linkedExpired], "shop-linked-expired", NOW)?.shopId,
    "shop-linked-expired"
  );
  assert.equal(resolveActiveOrganization([], "shop-primary", NOW), null);
});

test("mergeMemberships deduplicates linked orgs by shopId and computeExtendedExpiry handles active/expired dates", () => {
  const existing = [
    makeOrg({ shopId: "shop-1", name: "Store One", linkedMethod: "primary" }),
  ];
  const incoming = [
    makeOrg({ shopId: "shop-1", name: "Store One Updated", linkedMethod: "primary" }),
    makeOrg({ shopId: "shop-2", name: "Store Two", linkedMethod: "credential_link" }),
  ];

  const merged = mergeMemberships(existing, incoming);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].name, "Store One Updated");
  assert.equal(merged[1].shopId, "shop-2");

  // Extending an active future expiry adds onto the existing expiry
  const futureExtended = computeExtendedExpiry(daysFromNow(10), 30, NOW);
  assert.equal(calculateDaysRemaining(futureExtended, NOW), 40);

  // Extending an already expired subscription adds from `now`
  const expiredExtended = computeExtendedExpiry(daysFromNow(-15), 7, NOW);
  assert.equal(calculateDaysRemaining(expiredExtended, NOW), 7);
});

test("route protection matchers and redirect sanitizer behave safely", () => {
  assert.equal(isProtectedMerchantPath("/dashboard"), true);
  assert.equal(isProtectedMerchantPath("/orders"), true);
  assert.equal(isProtectedMerchantPath("/messages"), true);
  assert.equal(isProtectedMerchantPath("/integrations"), true);
  assert.equal(isProtectedMerchantPath("/reservations"), true);
  assert.equal(isProtectedMerchantPath("/inventory/stock"), true);
  assert.equal(isProtectedMerchantPath("/login"), false);
  assert.equal(isSuperAdminPath("/velo-admin"), true);
  assert.equal(isSuperAdminPath("/velo-admin/accounts"), true);
  assert.equal(isSuperAdminPath("/dashboard"), false);

  assert.equal(sanitizeRedirectPath("/orders?tab=new"), "/orders?tab=new");
  assert.equal(sanitizeRedirectPath("https://evil.example.com"), "/dashboard");
  assert.equal(sanitizeRedirectPath("//evil.example.com"), "/dashboard");
});

test("admin credentials verification, signed session tokens, and display name derivation work cleanly", async () => {
  assert.equal(isMatchingAdminCredentials("admin@gmail.com", "123456"), true);
  assert.equal(isMatchingAdminCredentials("ADMIN@GMAIL.COM", "123456"), true);
  assert.equal(isMatchingAdminCredentials("admin@gmail.com", "wrong"), false);
  assert.equal(isMatchingAdminCredentials("other@gmail.com", "123456"), false);

  const token = await signLocalSessionToken({
    id: "velo-super-admin",
    email: "admin@gmail.com",
    fullName: "Velo Admin",
    providers: ["email"],
    isSuperAdmin: true,
  });
  const verified = await verifyLocalSessionToken(token);
  assert.ok(verified);
  assert.equal(verified.email, "admin@gmail.com");
  assert.equal(verified.isSuperAdmin, true);

  // Tampered token must be rejected
  assert.equal(await verifyLocalSessionToken(`${token}tampered`), null);

  assert.equal(deriveDisplayName("Velo Admin", "admin@gmail.com"), "Velo Admin");
  assert.equal(deriveDisplayName(null, "hasitha.sathsara@brand.lk"), "Hasitha Sathsara");
});
