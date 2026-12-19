import {
  computeExtendedExpiry,
  getSubscriptionDisplayStatus,
  MS_PER_DAY,
  type DaysRemainingTone,
  type OrganizationEntitlement,
  type SubscriptionDisplayBadge,
  type SubscriptionStatus,
} from "@/lib/auth-org";

export interface AdminAccountRecord {
  shopId: string;
  name: string;
  city: string;
  ownerEmails: string[];
  providers: string[];
  plan: string;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  daysRemaining: number;
  displayStatus: SubscriptionDisplayBadge;
  tone: DaysRemainingTone;
  memberCount: number;
  createdAt: string;
}

interface DemoOrgInternal {
  shopId: string;
  name: string;
  city: string;
  ownerEmails: string[];
  providers: string[];
  plan: string;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  memberCount: number;
  createdAt: string;
}

const nowMs = Date.now();

const demoOrgs: DemoOrgInternal[] = [
  {
    shopId: "org-home-mart-lk",
    name: "Home Mart LK",
    city: "Colombo",
    ownerEmails: ["ops@homemart.lk"],
    providers: ["google", "email"],
    plan: "Velo OMS Pro",
    subscriptionStatus: "active",
    subscriptionExpiresAt: new Date(nowMs + 24 * MS_PER_DAY).toISOString(),
    memberCount: 4,
    createdAt: "2026-08-14T08:30:00Z",
  },
  {
    shopId: "org-serendib-botanics",
    name: "Serendib Botanics Store",
    city: "Kandy",
    ownerEmails: ["ops@homemart.lk", "founder@serendibbotanics.lk"],
    providers: ["email"],
    plan: "Velo OMS Starter",
    subscriptionStatus: "active",
    subscriptionExpiresAt: new Date(nowMs + 5 * MS_PER_DAY).toISOString(),
    memberCount: 2,
    createdAt: "2026-09-20T10:15:00Z",
  },
  {
    shopId: "org-ceylon-sneaker-lab",
    name: "Ceylon Sneaker Lab",
    city: "Galle",
    ownerEmails: ["hello@ceylonsneakerlab.lk"],
    providers: ["google"],
    plan: "Velo OMS Max",
    subscriptionStatus: "expired",
    subscriptionExpiresAt: new Date(nowMs - 3 * MS_PER_DAY).toISOString(),
    memberCount: 3,
    createdAt: "2026-07-02T11:00:00Z",
  },
  {
    shopId: "org-lanka-tech-hub",
    name: "Lanka Tech Hub",
    city: "Negombo",
    ownerEmails: ["billing@lankatechhub.lk"],
    providers: ["email"],
    plan: "Velo OMS Pro",
    subscriptionStatus: "suspended",
    subscriptionExpiresAt: new Date(nowMs + 12 * MS_PER_DAY).toISOString(),
    memberCount: 1,
    createdAt: "2026-10-05T09:00:00Z",
  },
];

// Local dev credentials store (email -> password) for customers provisioned via /velo-admin
const demoPasswords = new Map<string, string>();

function hydrateDemoRecord(org: DemoOrgInternal): AdminAccountRecord {
  const status = getSubscriptionDisplayStatus({
    subscriptionStatus: org.subscriptionStatus,
    subscriptionExpiresAt: org.subscriptionExpiresAt,
  });
  return {
    ...org,
    daysRemaining: status.daysRemaining,
    displayStatus: status.label,
    tone: status.tone,
  };
}

export function listDemoAdminAccounts(): AdminAccountRecord[] {
  return demoOrgs.map(hydrateDemoRecord);
}

export function listDemoEntitlements(email?: string, isSuperAdmin = false): OrganizationEntitlement[] {
  const matching = isSuperAdmin
    ? demoOrgs
    : demoOrgs.filter((o) =>
        email ? o.ownerEmails.some((e) => e.toLowerCase() === email.toLowerCase()) : false
      );

  return matching.map((org, idx) => ({
    shopId: org.shopId,
    name: org.name,
    plan: org.plan,
    subscriptionStatus: org.subscriptionStatus,
    subscriptionExpiresAt: org.subscriptionExpiresAt,
    role: "owner",
    linkedMethod: idx === 0 ? "primary" : "credential_link",
    city: org.city,
    monthlyOrderLimit:
      org.plan === "Velo OMS Max" ? 5000 : org.plan === "Velo OMS Pro" ? 1000 : 500,
    messagesSentThisMonth: 129,
  }));
}

export function verifyDemoCustomerCredentials(
  email: string,
  password: string
): { email: string; fullName: string; shopIds: string[] } | null {
  const normalized = email.trim().toLowerCase();
  const savedPassword = demoPasswords.get(normalized);
  if (!savedPassword || savedPassword !== password) return null;

  const orgs = demoOrgs.filter((o) =>
    o.ownerEmails.some((e) => e.toLowerCase() === normalized)
  );
  if (orgs.length === 0) return null;

  return {
    email: normalized,
    fullName: orgs[0].name,
    shopIds: orgs.map((o) => o.shopId),
  };
}

export function createDemoAdminAccount(params: {
  email: string;
  password?: string;
  hasPassword: boolean;
  businessName: string;
  city: string;
  plan: string;
  durationDays: number;
}): AdminAccountRecord {
  const normalizedEmail = params.email.trim().toLowerCase();
  if (params.password) {
    demoPasswords.set(normalizedEmail, params.password);
  }

  const created: DemoOrgInternal = {
    shopId: `org-${params.businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-${Date.now().toString(36)}`,
    name: params.businessName,
    city: params.city || "Colombo",
    ownerEmails: [normalizedEmail],
    providers: params.hasPassword ? ["email"] : ["google"],
    plan: params.plan,
    subscriptionStatus: "active",
    subscriptionExpiresAt: new Date(Date.now() + params.durationDays * MS_PER_DAY).toISOString(),
    memberCount: 1,
    createdAt: new Date().toISOString(),
  };
  demoOrgs.unshift(created);
  return hydrateDemoRecord(created);
}

export function updateDemoAdminSubscription(
  shopId: string,
  patch:
    | { action: "extend"; days: number }
    | { action: "set_expiry"; expiresAt: string }
    | { action: "set_status"; status: SubscriptionStatus }
    | { action: "update_plan"; plan: string }
): AdminAccountRecord | null {
  const target = demoOrgs.find((o) => o.shopId === shopId);
  if (!target) return null;

  if (patch.action === "extend") {
    target.subscriptionExpiresAt = computeExtendedExpiry(target.subscriptionExpiresAt, patch.days);
    target.subscriptionStatus = "active";
  } else if (patch.action === "set_expiry") {
    target.subscriptionExpiresAt = new Date(patch.expiresAt).toISOString();
    const isFuture = Date.parse(target.subscriptionExpiresAt) > Date.now();
    target.subscriptionStatus = isFuture ? "active" : "expired";
  } else if (patch.action === "set_status") {
    target.subscriptionStatus = patch.status;
  } else if (patch.action === "update_plan") {
    target.plan = patch.plan;
  }

  return hydrateDemoRecord(target);
}
