import { NextResponse } from "next/server";
import { VELO_SESSION_COOKIE } from "@/lib/local-auth";
import { VELO_AI_LIVE_COOKIE } from "@/lib/velo-live/session";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function POST() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => null);
    }
  }

  const res = NextResponse.json({ success: true });
  res.cookies.set(VELO_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  res.cookies.set(VELO_AI_LIVE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
