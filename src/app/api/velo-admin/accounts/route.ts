import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getSubscriptionDisplayStatus,
  MS_PER_DAY,
  type SubscriptionStatus,
} from "@/lib/auth-org";
import { extractAuthProviders, requireSuperAdmin } from "@/lib/supabase/auth-helpers";
import { createSupabaseAdminClient, hasServiceRoleKey } from "@/lib/supabase/server";
import {
  createDemoAdminAccount,
  listDemoAdminAccounts,
  type AdminAccountRecord,
} from "@/lib/velo-admin-demo-store";

const ProvisionCustomerSchema = z.object({
  email: z.string().trim().email("Enter a valid customer email address"),
  password: z.string().optional(),
  businessName: z.string().trim().min(2, "Business name must be at least 2 characters").max(120),
  city: z.string().trim().max(80).optional(),
  plan: z.string().trim().min(2).max(60).default("Velo OMS Pro"),
  durationDays: z.coerce.number().int().min(1, "Duration must be at least 1 day").max(3650),
});

function normalizeStatus(raw: string | null | undefined): SubscriptionStatus {
  if (raw === "active" || raw === "expired" || raw === "suspended" || raw === "pending_payment") {
    return raw;
  }
  return "active";
}

export async function GET() {
  try {
    const authCheck = await requireSuperAdmin();
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    if (authCheck.mode === "demo" || !hasServiceRoleKey()) {
      return NextResponse.json({
        mode: "demo",
        accounts: listDemoAdminAccounts(),
      });
    }

    const adminDb = createSupabaseAdminClient();
    if (!adminDb) {
      return NextResponse.json({ error: "Supabase admin client unavailable" }, { status: 500 });
    }

    const [{ data: orgs, error: orgsErr }, { data: memberships }, usersRes] = await Promise.all([
      adminDb
        .from("organizations")
        .select(
          "id, name, city, email, owner_user_id, plan, subscription_plan, subscription_status, subscription_expires_at, created_at"
        )
        .order("created_at", { ascending: false }),
      adminDb
        .from("user_business_memberships")
        .select("user_id, shop_id, role, linked_method"),
      adminDb.auth.admin.listUsers({ perPage: 1000 }),
    ]);

    if (orgsErr) {
      return NextResponse.json({ error: orgsErr.message }, { status: 500 });
    }

    const usersById = new Map<string, { email: string; providers: string[] }>();
    for (const u of usersRes.data?.users ?? []) {
      usersById.set(u.id, {
        email: u.email || "",
        providers: extractAuthProviders(u),
      });
    }

    const accounts: AdminAccountRecord[] = (orgs ?? []).map((org) => {
      const orgMembers = (memberships ?? []).filter((m) => m.shop_id === org.id);
      const ownerUserIds = new Set<string>();
      if (org.owner_user_id) ownerUserIds.add(org.owner_user_id);
      for (const m of orgMembers) {
        if (m.role === "owner") ownerUserIds.add(m.user_id);
      }

      const ownerEmails = new Set<string>();
      const providers = new Set<string>();

      for (const uid of ownerUserIds) {
        const u = usersById.get(uid);
        if (u?.email) ownerEmails.add(u.email);
        for (const p of u?.providers ?? []) providers.add(p);
      }
      if (ownerEmails.size === 0 && org.email) {
        ownerEmails.add(org.email);
      }
      if (providers.size === 0) {
        providers.add("email");
      }

      const subStatus = normalizeStatus(org.subscription_status);
      const display = getSubscriptionDisplayStatus({
        subscriptionStatus: subStatus,
        subscriptionExpiresAt: org.subscription_expires_at,
      });

      return {
        shopId: org.id,
        name: org.name,
        city: org.city || "Colombo",
        ownerEmails: Array.from(ownerEmails),
        providers: Array.from(providers),
        plan: org.subscription_plan || org.plan || "Velo OMS Pro",
        subscriptionStatus: subStatus,
        subscriptionExpiresAt: org.subscription_expires_at,
        daysRemaining: display.daysRemaining,
        displayStatus: display.label,
        tone: display.tone,
        memberCount: Math.max(1, orgMembers.length),
        createdAt: org.created_at,
      };
    });

    return NextResponse.json({
      mode: "live",
      accounts,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load accounts" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const authCheck = await requireSuperAdmin();
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const body = await req.json();
    const parsed = ProvisionCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid customer provisioning payload" },
        { status: 400 }
      );
    }

    const { email, password, businessName, city = "Colombo", plan, durationDays } = parsed.data;
    const cleanPassword = password?.trim() || "";

    if (cleanPassword && cleanPassword.length < 6) {
      return NextResponse.json(
        { error: "Initial password must be at least 6 characters (or leave blank for Google Sign-In)." },
        { status: 400 }
      );
    }

    if (authCheck.mode === "demo" || !hasServiceRoleKey()) {
      const account = createDemoAdminAccount({
        email,
        password: cleanPassword || undefined,
        hasPassword: Boolean(cleanPassword),
        businessName,
        city,
        plan,
        durationDays,
      });
      return NextResponse.json({
        success: true,
        account,
        message: `Provisioned '${businessName}' for ${email} (${durationDays} days active).`,
      });
    }

    const adminDb = createSupabaseAdminClient();
    if (!adminDb) {
      return NextResponse.json({ error: "Supabase service role client unavailable" }, { status: 500 });
    }

    // 1. Find existing Auth user by email OR create new Auth user via supabase.auth.admin
    const { data: listData, error: listError } = await adminDb.auth.admin.listUsers({
      perPage: 1000,
    });
    if (listError) {
      return NextResponse.json({ error: listError.message }, { status: 500 });
    }

    let authUser = (listData?.users ?? []).find(
      (u) => u.email?.toLowerCase() === email.toLowerCase()
    );

    if (!authUser) {
      const { data: createdUserData, error: createUserError } =
        await adminDb.auth.admin.createUser({
          email,
          password: cleanPassword || crypto.randomBytes(24).toString("hex"),
          email_confirm: true,
          user_metadata: {
            full_name: businessName,
            provisioned_by_velo_admin: true,
          },
        });

      if (createUserError || !createdUserData.user) {
        return NextResponse.json(
          { error: createUserError?.message || "Failed to create Auth user" },
          { status: 500 }
        );
      }
      authUser = createdUserData.user;
    } else if (cleanPassword) {
      // Optional password update if Super Admin supplied an initial password for existing user
      await adminDb.auth.admin.updateUserById(authUser.id, { password: cleanPassword });
    }

    const expiresAt = new Date(Date.now() + durationDays * MS_PER_DAY).toISOString();

    // 2. Create the organizations (business) row with active subscription entitlement
    const { data: orgRow, error: orgError } = await adminDb
      .from("organizations")
      .insert({
        name: businessName,
        city,
        email,
        owner_user_id: authUser.id,
        plan,
        subscription_plan: plan,
        subscription_status: "active",
        subscription_expires_at: expiresAt,
      })
      .select(
        "id, name, city, plan, subscription_plan, subscription_status, subscription_expires_at, created_at"
      )
      .single();

    if (orgError || !orgRow) {
      return NextResponse.json(
        { error: orgError?.message || "Failed to create business record" },
        { status: 500 }
      );
    }

    // 3. Create default Main BR1 branch & owner membership
    await adminDb.from("branches").insert({
      organization_id: orgRow.id,
      name: "Main BR1",
      code: "BR1",
      city,
      is_default: true,
    });

    const { error: memberError } = await adminDb.from("user_business_memberships").upsert(
      {
        user_id: authUser.id,
        shop_id: orgRow.id,
        role: "owner",
        linked_method: "primary",
      },
      { onConflict: "user_id,shop_id" }
    );

    if (memberError) {
      return NextResponse.json(
        { error: memberError.message || "Business created, but membership link failed" },
        { status: 500 }
      );
    }

    const display = getSubscriptionDisplayStatus({
      subscriptionStatus: "active",
      subscriptionExpiresAt: expiresAt,
    });

    const account: AdminAccountRecord = {
      shopId: orgRow.id,
      name: orgRow.name,
      city: orgRow.city || city,
      ownerEmails: [email],
      providers: extractAuthProviders(authUser),
      plan: orgRow.subscription_plan || orgRow.plan || plan,
      subscriptionStatus: "active",
      subscriptionExpiresAt: expiresAt,
      daysRemaining: display.daysRemaining,
      displayStatus: display.label,
      tone: display.tone,
      memberCount: 1,
      createdAt: orgRow.created_at,
    };

    return NextResponse.json({
      success: true,
      account,
      message: `Provisioned '${businessName}' for ${email} (${durationDays} days active).`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to provision paid customer" },
      { status: 500 }
    );
  }
}
