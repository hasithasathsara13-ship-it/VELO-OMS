import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerAuthContext } from "@/lib/supabase/auth-helpers";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { OrganizationEntitlement } from "@/lib/auth-org";

const CreateOrgSchema = z.object({
  name: z.string().trim().min(2, "Business name must be at least 2 characters").max(120),
  city: z.string().trim().max(80).optional(),
  plan: z.enum(["Velo OMS Starter", "Velo OMS Pro", "Velo OMS Max"]).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateOrgSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid organization details" },
        { status: 400 }
      );
    }

    const { name, city = "Colombo", plan = "Velo OMS Pro" } = parsed.data;
    const ctx = await getServerAuthContext();

    // Demo/sandbox mode when Supabase env vars are not set
    if (!isSupabaseConfigured()) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const created: OrganizationEntitlement = {
        shopId: `org-${slug || "store"}-${Date.now().toString(36)}`,
        name,
        plan,
        subscriptionStatus: "pending_payment",
        subscriptionExpiresAt: null,
        role: "owner",
        linkedMethod: "created",
        city,
        monthlyOrderLimit: plan === "Velo OMS Max" ? 5000 : plan === "Velo OMS Pro" ? 2500 : 500,
        messagesSentThisMonth: 0,
      };
      return NextResponse.json({
        success: true,
        organization: created,
        message: `'${name}' created. Complete subscription activation to unlock live operations.`,
      });
    }

    if (!ctx.user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const adminDb = createSupabaseAdminClient();
    if (!adminDb) {
      return NextResponse.json({ error: "Database service unavailable" }, { status: 500 });
    }

    const status = ctx.user.isSuperAdmin ? "active" : "pending_payment";
    const expiresAt = ctx.user.isSuperAdmin
      ? new Date(Date.now() + 30 * 86_400_000).toISOString()
      : new Date().toISOString();

    const { data: orgRow, error: orgError } = await adminDb
      .from("organizations")
      .insert({
        name,
        city,
        email: ctx.user.email,
        owner_user_id: ctx.user.id,
        plan,
        subscription_plan: plan,
        subscription_status: status,
        subscription_expires_at: expiresAt,
      })
      .select(
        "id, name, plan, subscription_plan, subscription_status, subscription_expires_at, city, br_number, monthly_order_limit, messages_sent_this_month"
      )
      .single();

    if (orgError || !orgRow) {
      return NextResponse.json(
        { error: orgError?.message || "Failed to create organization" },
        { status: 500 }
      );
    }

    // Create default primary branch
    await adminDb.from("branches").insert({
      organization_id: orgRow.id,
      name: "Main BR1",
      code: "BR1",
      city,
      is_default: true,
    });

    // Link current user in user_business_memberships as owner
    await adminDb.from("user_business_memberships").upsert(
      {
        user_id: ctx.user.id,
        shop_id: orgRow.id,
        role: "owner",
        linked_method: "created",
      },
      { onConflict: "user_id,shop_id" }
    );

    const entitlement: OrganizationEntitlement = {
      shopId: orgRow.id,
      name: orgRow.name,
      plan: orgRow.subscription_plan || orgRow.plan || plan,
      subscriptionStatus: orgRow.subscription_status,
      subscriptionExpiresAt: orgRow.subscription_expires_at,
      role: "owner",
      linkedMethod: "created",
      city: orgRow.city ?? city,
      brNumber: orgRow.br_number ?? undefined,
      monthlyOrderLimit: orgRow.monthly_order_limit ?? undefined,
      messagesSentThisMonth: orgRow.messages_sent_this_month ?? 0,
    };

    return NextResponse.json({
      success: true,
      organization: entitlement,
      message:
        status === "active"
          ? `'${name}' created and activated.`
          : `'${name}' created with Pending Payment status. Contact Velo AI billing to activate.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create organization" },
      { status: 500 }
    );
  }
}
