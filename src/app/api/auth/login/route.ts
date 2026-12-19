import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeRedirectPath } from "@/lib/auth-org";
import {
  deriveDisplayName,
  isMatchingAdminCredentials,
  signLocalSessionToken,
  VELO_SESSION_COOKIE,
} from "@/lib/local-auth";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  hasServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import { checkUserIsSuperAdmin } from "@/lib/supabase/auth-helpers";
import { verifyDemoCustomerCredentials } from "@/lib/velo-admin-demo-store";
import {
  authenticateWithVeloAi,
  isVeloAiSupabaseConfigured,
  provisionVeloAiCustomerInOms,
} from "@/lib/velo-sync/auth";
import { encodeVeloLiveCookie, VELO_AI_LIVE_COOKIE } from "@/lib/velo-live/session";

const LoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Valid email and password are required." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const { password } = parsed.data;
    const requestedNext = parsed.data.next ? sanitizeRedirectPath(parsed.data.next, "") : "";

    // 1. Velo OMS Super Admin login (admin@gmail.com / 123456 or env-configured admin)
    if (isMatchingAdminCredentials(email, password)) {
      let adminUserId = "velo-super-admin";

      // If Supabase service role is configured, ensure admin user & profile also exist in Supabase
      if (hasServiceRoleKey()) {
        const adminDb = createSupabaseAdminClient();
        if (adminDb) {
          const { data: listData } = await adminDb.auth.admin.listUsers({ perPage: 1000 });
          let supaAdmin = (listData?.users ?? []).find(
            (u) => u.email?.toLowerCase() === email
          );

          if (!supaAdmin) {
            const { data: created } = await adminDb.auth.admin.createUser({
              email,
              password,
              email_confirm: true,
              app_metadata: { is_super_admin: true },
              user_metadata: { full_name: "Velo Admin" },
            });
            supaAdmin = created?.user ?? undefined;
          } else {
            await adminDb.auth.admin.updateUserById(supaAdmin.id, {
              password,
              app_metadata: { ...(supaAdmin.app_metadata ?? {}), is_super_admin: true },
            });
          }

          if (supaAdmin) {
            adminUserId = supaAdmin.id;
            await adminDb.from("user_profiles").upsert(
              {
                user_id: supaAdmin.id,
                email,
                full_name: "Velo Admin",
                is_super_admin: true,
              },
              { onConflict: "user_id" }
            );
          }

          // Also establish Supabase SSR session if available
          const serverSupabase = await createSupabaseServerClient();
          if (serverSupabase) {
            await serverSupabase.auth.signInWithPassword({ email, password }).catch(() => null);
          }
        }
      }

      const token = await signLocalSessionToken({
        id: adminUserId,
        email,
        fullName: "Velo Admin",
        providers: ["email"],
        isSuperAdmin: true,
      });

      const redirectTo = requestedNext || "/velo-admin";
      const res = NextResponse.json({
        success: true,
        isSuperAdmin: true,
        redirectTo,
      });
      res.cookies.set(VELO_SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    // 2. Priority: Authenticate against Velo.ai WhatsApp Bot Supabase FIRST if configured
    //    so existing Velo.ai customers (e.g. Home Mart LK) ALWAYS receive their live Velo.ai session cookie!
    if (isVeloAiSupabaseConfigured()) {
      const veloCustomer = await authenticateWithVeloAi(email, password);
      if (veloCustomer) {
        let omsUserId = `velo-${veloCustomer.veloUserId}`;
        let organizationId: string | null = null;

        if (hasServiceRoleKey()) {
          const adminDb = createSupabaseAdminClient();
          if (adminDb) {
            const provisioned = await provisionVeloAiCustomerInOms(veloCustomer, password, adminDb);
            omsUserId = provisioned.omsUserId;
            organizationId = provisioned.organizationId;
          }
        }

        const token = await signLocalSessionToken({
          id: omsUserId,
          email: veloCustomer.email,
          fullName: veloCustomer.fullName,
          providers: ["email", "velo_ai"],
          isSuperAdmin: false,
          shopIds: organizationId ? [organizationId] : [veloCustomer.workspaceId],
          veloBusinessName: veloCustomer.businessName,
          veloWorkspaceId: veloCustomer.workspaceId,
          veloUserId: veloCustomer.veloUserId,
        });

        const liveCookieVal = encodeVeloLiveCookie({
          accessToken: veloCustomer.accessToken,
          refreshToken: veloCustomer.refreshToken || "",
          shopId: veloCustomer.workspaceId,
          veloUserId: veloCustomer.veloUserId,
          email: veloCustomer.email,
          businessName: veloCustomer.businessName,
        });

        const redirectTo = requestedNext || "/dashboard";
        const res = NextResponse.json({
          success: true,
          isSuperAdmin: false,
          isVeloAiCustomer: true,
          businessName: veloCustomer.businessName,
          redirectTo,
        });
        res.cookies.set(VELO_SESSION_COOKIE, token, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 60 * 60 * 24 * 7,
        });
        res.cookies.set(VELO_AI_LIVE_COOKIE, liveCookieVal, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 60 * 60 * 24 * 7,
        });
        return res;
      }
    }

    // 3. Live Velo OMS Supabase Email/Password sign-in when configured
    let omsSupabaseError: string | null = null;
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (!error && data.user) {
          const adminOrUser = createSupabaseAdminClient() ?? supabase;
          const isSuperAdmin = await checkUserIsSuperAdmin(data.user, adminOrUser);
          const redirectTo = requestedNext || (isSuperAdmin ? "/velo-admin" : "/dashboard");

          const res = NextResponse.json({
            success: true,
            isSuperAdmin,
            redirectTo,
          });
          res.cookies.delete(VELO_SESSION_COOKIE);
          return res;
        }
        omsSupabaseError = error?.message || null;
      }
    }

    // 4. Local/preview mode: allow customers provisioned inside /velo-admin to log in
    const demoUser = verifyDemoCustomerCredentials(email, password);
    if (demoUser) {
      const token = await signLocalSessionToken({
        id: `demo-usr-${email.replace(/[^a-z0-9]/g, "")}`,
        email: demoUser.email,
        fullName: deriveDisplayName(demoUser.fullName, demoUser.email),
        providers: ["email"],
        isSuperAdmin: false,
        shopIds: demoUser.shopIds,
      });
      const redirectTo = requestedNext || "/dashboard";
      const res = NextResponse.json({
        success: true,
        isSuperAdmin: false,
        redirectTo,
      });
      res.cookies.set(VELO_SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    return NextResponse.json(
      { error: omsSupabaseError || "Invalid email or password." },
      { status: 401 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sign-in failed" },
      { status: 500 }
    );
  }
}
