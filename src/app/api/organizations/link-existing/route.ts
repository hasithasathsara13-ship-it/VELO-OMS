import { NextResponse } from "next/server";
import { z } from "zod";
import {
  fetchUserOrganizationEntitlements,
  getServerAuthContext,
} from "@/lib/supabase/auth-helpers";
import {
  createIsolatedSupabaseAuthClient,
  createSupabaseAdminClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import type { OrganizationEntitlement } from "@/lib/auth-org";
import {
  authenticateWithVeloAi,
  isVeloAiSupabaseConfigured,
  provisionVeloAiCustomerInOms,
} from "@/lib/velo-sync/auth";

const LinkExistingSchema = z.object({
  email: z.string().trim().email("Enter a valid Velo AI email address"),
  password: z.string().min(4, "Enter the password for that Velo AI account"),
});

/**
 * Links businesses owned by an existing secondary Velo AI account into the
 * currently authenticated user's `user_business_memberships` WITHOUT touching
 * or overwriting the caller's active browser session cookies.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LinkExistingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Valid Velo email and password are required." },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const ctx = await getServerAuthContext();

    // Demo/sandbox preview when Supabase env vars are not configured
    if (!isSupabaseConfigured()) {
      const label = email.split("@")[0].replace(/[._-]+/g, " ");
      const formattedName =
        label
          .split(" ")
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ") + " Store";

      const synthetic: OrganizationEntitlement = {
        shopId: `org-linked-${email.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12)}`,
        name: formattedName,
        plan: "Velo OMS Pro",
        subscriptionStatus: "active",
        subscriptionExpiresAt: new Date(Date.now() + 28 * 86_400_000).toISOString(),
        role: "owner",
        linkedMethod: "credential_link",
        city: "Colombo",
        monthlyOrderLimit: 2500,
        messagesSentThisMonth: 42,
      };

      return NextResponse.json({
        success: true,
        linkedOrganizations: [synthetic],
        addedCount: 1,
        message: `Verified ${email} and linked '${formattedName}' to your switcher.`,
      });
    }

    if (!ctx.user) {
      return NextResponse.json({ error: "You must be signed in to link accounts." }, { status: 401 });
    }

    if (ctx.user.email.toLowerCase() === email.toLowerCase()) {
      return NextResponse.json(
        { error: "That email belongs to your currently signed-in account." },
        { status: 400 }
      );
    }

    // CRITICAL: Verify target account credentials using a strictly isolated,
    // non-persistent auth client so the caller's browser session is never overwritten.
    const isolatedAuth = createIsolatedSupabaseAuthClient();
    const adminDb = createSupabaseAdminClient();
    if (!isolatedAuth || !adminDb) {
      return NextResponse.json({ error: "Supabase service is not configured." }, { status: 500 });
    }

    const { data: verifyData, error: verifyError } = await isolatedAuth.auth.signInWithPassword({
      email,
      password,
    });

    if (verifyError || !verifyData.user) {
      // Fallback: check existing Velo.ai WhatsApp Bot Supabase credentials
      if (isVeloAiSupabaseConfigured()) {
        const veloCustomer = await authenticateWithVeloAi(email, password);
        if (veloCustomer) {
          const { organizationId } = await provisionVeloAiCustomerInOms(veloCustomer, password, adminDb);
          const linkedShopId = organizationId || veloCustomer.workspaceId;

          if (organizationId && /^[0-9a-f-]{36}$/i.test(ctx.user.id)) {
            await adminDb
              .from("user_business_memberships")
              .upsert(
                {
                  user_id: ctx.user.id,
                  shop_id: organizationId,
                  role: "owner",
                  linked_method: "credential_link",
                },
                { onConflict: "user_id,shop_id" }
              )
              .then(() => null);
          }

          const linkedOrg: OrganizationEntitlement = {
            shopId: linkedShopId,
            name: veloCustomer.businessName,
            plan: "Velo OMS Pro",
            subscriptionStatus: "active",
            subscriptionExpiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
            role: "owner",
            linkedMethod: "credential_link",
            city: veloCustomer.city,
            monthlyOrderLimit: 2500,
            messagesSentThisMonth: 0,
          };

          return NextResponse.json({
            success: true,
            linkedOrganizations: [linkedOrg],
            addedCount: 1,
            message: `Verified Velo.ai account ${veloCustomer.email} and linked '${veloCustomer.businessName}'.`,
          });
        }
      }

      return NextResponse.json(
        { error: "Invalid email or password for the existing Velo AI account." },
        { status: 401 }
      );
    }

    const targetUserId = verifyData.user.id;

    // Look up all businesses owned by the verified secondary user
    const targetOrgs = await fetchUserOrganizationEntitlements(targetUserId, adminDb);
    const ownedOrgs = targetOrgs.filter((org) => org.role === "owner");

    if (ownedOrgs.length === 0) {
      return NextResponse.json(
        { error: `No businesses owned by ${email} were found to link.` },
        { status: 404 }
      );
    }

    // Insert into user_business_memberships for the current logged-in caller
    const rowsToUpsert = ownedOrgs.map((org) => ({
      user_id: ctx.user!.id,
      shop_id: org.shopId,
      role: "owner" as const,
      linked_method: "credential_link" as const,
    }));

    const { error: upsertError } = await adminDb
      .from("user_business_memberships")
      .upsert(rowsToUpsert, { onConflict: "user_id,shop_id" });

    if (upsertError) {
      return NextResponse.json(
        { error: upsertError.message || "Failed to link organizations." },
        { status: 500 }
      );
    }

    const linkedOrganizations: OrganizationEntitlement[] = ownedOrgs.map((org) => ({
      ...org,
      role: "owner",
      linkedMethod: "credential_link",
    }));

    return NextResponse.json({
      success: true,
      linkedOrganizations,
      addedCount: linkedOrganizations.length,
      message: `Linked ${linkedOrganizations.length} organization${linkedOrganizations.length === 1 ? "" : "s"} from ${email}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to link existing Velo account" },
      { status: 500 }
    );
  }
}
