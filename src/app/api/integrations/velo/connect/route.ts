import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateWithVeloAi, isVeloAiSupabaseConfigured } from "@/lib/velo-sync/auth";
import { encodeVeloLiveCookie, VELO_AI_LIVE_COOKIE } from "@/lib/velo-live/session";
import { connectVeloAccount } from "@/lib/velo-sync/service";

const ConnectSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
  organizationId: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ConnectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid Velo.ai email and password." },
        { status: 400 }
      );
    }

    if (isVeloAiSupabaseConfigured()) {
      const veloCustomer = await authenticateWithVeloAi(parsed.data.email, parsed.data.password);
      if (!veloCustomer) {
        return NextResponse.json(
          { error: "Invalid Velo.ai email or password." },
          { status: 401 }
        );
      }

      const liveCookieVal = encodeVeloLiveCookie({
        accessToken: veloCustomer.accessToken,
        refreshToken: veloCustomer.refreshToken || "",
        shopId: veloCustomer.workspaceId,
        veloUserId: veloCustomer.veloUserId,
        email: veloCustomer.email,
        businessName: veloCustomer.businessName,
      });

      const res = NextResponse.json({
        success: true,
        connected: true,
        email: veloCustomer.email,
        veloUserId: veloCustomer.veloUserId,
        workspaceId: veloCustomer.workspaceId,
        workspaceName: veloCustomer.businessName,
        mode: "live",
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

    const result = await connectVeloAccount(parsed.data);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to connect Velo.ai account";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
