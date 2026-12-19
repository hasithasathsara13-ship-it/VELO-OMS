import { NextResponse } from "next/server";
import { z } from "zod";
import {
  computeExtendedExpiry,
  getSubscriptionDisplayStatus,
  type SubscriptionStatus,
} from "@/lib/auth-org";
import { requireSuperAdmin } from "@/lib/supabase/auth-helpers";
import { createSupabaseAdminClient, hasServiceRoleKey } from "@/lib/supabase/server";
import { updateDemoAdminSubscription } from "@/lib/velo-admin-demo-store";

const SubscriptionPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("extend"),
    days: z.coerce.number().int().min(1).max(3650),
  }),
  z.object({
    action: z.literal("set_expiry"),
    expiresAt: z.string().min(8),
  }),
  z.object({
    action: z.literal("set_status"),
    status: z.enum(["active", "expired", "suspended", "pending_payment"]),
  }),
  z.object({
    action: z.literal("update_plan"),
    plan: z.string().trim().min(2).max(60),
  }),
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ shopId: string }> }
) {
  try {
    const authCheck = await requireSuperAdmin();
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { shopId } = await context.params;
    if (!shopId) {
      return NextResponse.json({ error: "Missing shopId" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = SubscriptionPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid subscription update action" },
        { status: 400 }
      );
    }

    if (authCheck.mode === "demo" || !hasServiceRoleKey()) {
      const updated = updateDemoAdminSubscription(shopId, parsed.data);
      if (!updated) {
        return NextResponse.json({ error: "Organization not found" }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        account: updated,
      });
    }

    const adminDb = createSupabaseAdminClient();
    if (!adminDb) {
      return NextResponse.json({ error: "Supabase service role client unavailable" }, { status: 500 });
    }

    const { data: currentOrg, error: fetchError } = await adminDb
      .from("organizations")
      .select("id, name, plan, subscription_plan, subscription_status, subscription_expires_at")
      .eq("id", shopId)
      .single();

    if (fetchError || !currentOrg) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const updatePayload: Record<string, string> = {
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.action === "extend") {
      updatePayload.subscription_expires_at = computeExtendedExpiry(
        currentOrg.subscription_expires_at,
        parsed.data.days
      );
      updatePayload.subscription_status = "active";
    } else if (parsed.data.action === "set_expiry") {
      const parsedDate = new Date(parsed.data.expiresAt);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Invalid custom expiry date" }, { status: 400 });
      }
      updatePayload.subscription_expires_at = parsedDate.toISOString();
      updatePayload.subscription_status =
        parsedDate.getTime() > Date.now() ? "active" : "expired";
    } else if (parsed.data.action === "set_status") {
      updatePayload.subscription_status = parsed.data.status;
    } else if (parsed.data.action === "update_plan") {
      updatePayload.plan = parsed.data.plan;
      updatePayload.subscription_plan = parsed.data.plan;
    }

    const { data: updatedOrg, error: updateError } = await adminDb
      .from("organizations")
      .update(updatePayload)
      .eq("id", shopId)
      .select("id, name, plan, subscription_plan, subscription_status, subscription_expires_at")
      .single();

    if (updateError || !updatedOrg) {
      return NextResponse.json(
        { error: updateError?.message || "Failed to update subscription" },
        { status: 500 }
      );
    }

    const status: SubscriptionStatus =
      updatedOrg.subscription_status === "active" ||
      updatedOrg.subscription_status === "expired" ||
      updatedOrg.subscription_status === "suspended" ||
      updatedOrg.subscription_status === "pending_payment"
        ? updatedOrg.subscription_status
        : "active";

    const display = getSubscriptionDisplayStatus({
      subscriptionStatus: status,
      subscriptionExpiresAt: updatedOrg.subscription_expires_at,
    });

    return NextResponse.json({
      success: true,
      subscription: {
        shopId: updatedOrg.id,
        plan: updatedOrg.subscription_plan || updatedOrg.plan,
        subscriptionStatus: status,
        subscriptionExpiresAt: updatedOrg.subscription_expires_at,
        daysRemaining: display.daysRemaining,
        displayStatus: display.label,
        tone: display.tone,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update subscription" },
      { status: 500 }
    );
  }
}
