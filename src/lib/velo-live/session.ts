import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { decryptToken, encryptToken } from "@/lib/velo-sync/service";

export const VELO_AI_LIVE_COOKIE = "velo_ai_live_session";

export interface VeloLiveSessionPayload {
  accessToken: string;
  refreshToken: string;
  shopId: string;
  veloUserId: string;
  email: string;
  businessName: string;
}

export function encodeVeloLiveCookie(payload: VeloLiveSessionPayload): string {
  return encryptToken(JSON.stringify(payload));
}

export function decodeVeloLiveCookie(raw: string | undefined | null): VeloLiveSessionPayload | null {
  if (!raw) return null;
  try {
    const json = decryptToken(raw);
    if (!json) return null;
    const parsed = JSON.parse(json) as VeloLiveSessionPayload;
    if (!parsed?.accessToken || !parsed?.shopId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface LiveVeloClientContext {
  client: SupabaseClient;
  session: VeloLiveSessionPayload;
  refreshedCookieValue: string | null;
}

/**
 * Creates a live, RLS-authenticated Velo.ai Supabase client strictly scoped to the
 * currently signed-in Velo.ai business owner's credentials (auto-refreshing if expired).
 */
export async function getAuthenticatedVeloClient(): Promise<LiveVeloClientContext | null> {
  const veloUrl = process.env.VELO_AI_SUPABASE_URL;
  const veloAnon = process.env.VELO_AI_SUPABASE_ANON_KEY;
  if (!veloUrl || !veloAnon) return null;

  const cookieStore = await cookies();
  const raw = cookieStore.get(VELO_AI_LIVE_COOKIE)?.value;
  const session = decodeVeloLiveCookie(raw);
  if (!session) return null;

  const client = createClient(veloUrl, veloAnon, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
      },
    },
  });

  let refreshedCookieValue: string | null = null;
  let activeSession = session;

  // Verify token validity and auto-refresh using refreshToken if expired
  const { data: userCheck, error: userErr } = await client.auth.getUser(session.accessToken);
  if (userErr || !userCheck?.user) {
    if (session.refreshToken) {
      const { data: refData, error: refErr } = await client.auth.setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
      });
      if (!refErr && refData?.session?.access_token) {
        activeSession = {
          ...session,
          accessToken: refData.session.access_token,
          refreshToken: refData.session.refresh_token || session.refreshToken,
        };
        refreshedCookieValue = encodeVeloLiveCookie(activeSession);

        const refreshedClient = createClient(veloUrl, veloAnon, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
          global: {
            headers: {
              Authorization: `Bearer ${activeSession.accessToken}`,
            },
          },
        });
        return { client: refreshedClient, session: activeSession, refreshedCookieValue };
      }
    }
    return null;
  }

  return { client, session: activeSession, refreshedCookieValue };
}
