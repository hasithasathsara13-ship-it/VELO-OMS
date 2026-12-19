import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  ACTIVE_SHOP_COOKIE,
  resolveActiveOrganization,
} from "@/lib/auth-org";
import { getServerAuthContext } from "@/lib/supabase/auth-helpers";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const cookieShopId = cookieStore.get(ACTIVE_SHOP_COOKIE)?.value ?? null;
    const ctx = await getServerAuthContext();

    if (!ctx.user) {
      return NextResponse.json({
        authenticated: false,
        mode: ctx.configured ? "live" : "demo",
        user: null,
        organizations: [],
        activeShopId: null,
      });
    }

    const active = resolveActiveOrganization(ctx.memberships, cookieShopId);

    return NextResponse.json({
      authenticated: true,
      mode: ctx.configured ? "live" : "demo",
      user: ctx.user,
      organizations: ctx.memberships,
      activeShopId: active?.shopId ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load workspace context" },
      { status: 500 }
    );
  }
}

const SwitchSchema = z.object({
  shopId: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = SwitchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid shopId" }, { status: 400 });
    }

    const ctx = await getServerAuthContext();
    if (!ctx.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const hasAccess =
      ctx.user.isSuperAdmin || ctx.memberships.some((m) => m.shopId === parsed.data.shopId);
    if (!hasAccess) {
      return NextResponse.json({ error: "Forbidden organization" }, { status: 403 });
    }

    const res = NextResponse.json({ success: true, activeShopId: parsed.data.shopId });
    res.cookies.set(ACTIVE_SHOP_COOKIE, parsed.data.shopId, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to switch organization" },
      { status: 500 }
    );
  }
}
