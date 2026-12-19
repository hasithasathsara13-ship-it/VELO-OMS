import { NextResponse } from "next/server";
import { mapVeloRawStatusToOms, mapOmsStatusToVeloDb, normalizeCourierKey } from "@/lib/velo-live/order-status";
import { getAuthenticatedVeloClient, VELO_AI_LIVE_COOKIE } from "@/lib/velo-live/session";

export const dynamic = "force-dynamic";

async function fetchKoombiyoLatestStatus(apiKey: string, waybill: string): Promise<{ status?: string; branch?: string } | null> {
  try {
    const res = await fetch("https://client.koombiyodelivery.lk/clientapi/v2/order/tracking", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ waybill_id: waybill }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const list = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
    const latest = list[0] || list[list.length - 1];
    if (!latest) return null;
    return {
      status: String(latest.status || latest.order_status || ""),
      branch: String(latest.branch_name || ""),
    };
  } catch {
    return null;
  }
}

async function fetchRoyalExpressLatestStatus(hash: string, waybill: string): Promise<{ status?: string; branch?: string } | null> {
  try {
    const authRes = await fetch(
      "https://v2-operations.api.curfox.com/api/staff/merchant/business/test-intergration",
      {
        headers: {
          "x-tenant": "royalexpress",
          "x-api-key": hash,
          Authorization: `Bearer ${hash}`,
        },
        signal: AbortSignal.timeout(8_000),
      }
    );
    const token = authRes.ok ? ((await authRes.json().catch(() => ({})))?.token || hash) : hash;
    const res = await fetch(
      `https://v2-operations.api.curfox.com/api/staff/order/tracking/${encodeURIComponent(waybill)}`,
      {
        headers: {
          "x-tenant": "royalexpress",
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const history = Array.isArray(data?.data) ? data.data : [];
    const latest = history[0];
    if (!latest) return null;
    return {
      status: String(latest.status?.name || latest.status || ""),
      branch: String(latest.branch?.name || latest.branch_name || ""),
    };
  } catch {
    return null;
  }
}

/**
 * Real-time courier sync: polls live courier tracking APIs for active parcels
 * (Packed, At Dest. Warehouse, Assigned to Driver, Re-Route, Rescheduled)
 * using the signed-in Velo.ai business's courier credentials and writes updates back to Velo.ai `orders`.
 */
export async function POST() {
  try {
    const veloCtx = await getAuthenticatedVeloClient();
    if (!veloCtx) {
      return NextResponse.json({ synced: false, error: "Sign in with a Velo.ai business account first." }, { status: 401 });
    }

    const { client, session, refreshedCookieValue } = veloCtx;
    const shopId = session.shopId;

    const { data: biz } = await client
      .from("businesses")
      .select("courier_provider, courier_api_key, courier_merchant_id, courier_active")
      .eq("id", shopId)
      .maybeSingle();

    const { data: activeOrders } = await client
      .from("orders")
      .select("id, status, waybill_tracking_id, courier_provider, order_notes")
      .eq("shop_id", shopId)
      .not("waybill_tracking_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(100);

    const candidates = (Array.isArray(activeOrders) ? activeOrders : []).filter((o) => {
      const st = mapVeloRawStatusToOms(o.status, o.order_notes as string | null);
      return (
        Boolean(String(o.waybill_tracking_id || "").trim()) &&
        st !== "Delivered" &&
        st !== "Return" &&
        st !== "Cancelled"
      );
    });

    const apiKey = String(biz?.courier_api_key || "").trim();
    const defaultProvider = normalizeCourierKey(biz?.courier_provider);
    let updatedCount = 0;

    if (apiKey && candidates.length > 0) {
      for (const ord of candidates.slice(0, 35)) {
        const provider = normalizeCourierKey(ord.courier_provider) || defaultProvider;
        const waybill = String(ord.waybill_tracking_id || "").trim();
        let latest: { status?: string; branch?: string } | null = null;

        if (provider === "koombiyo") {
          latest = await fetchKoombiyoLatestStatus(apiKey, waybill);
        } else if (provider === "royal_express") {
          latest = await fetchRoyalExpressLatestStatus(apiKey, waybill);
        }

        if (latest?.status) {
          const mappedOms = mapVeloRawStatusToOms(latest.status);
          const nextDbStatus = mapOmsStatusToVeloDb(mappedOms);
          const prevDbStatus = String(ord.status || "").toLowerCase();
          const liveNote = `[${provider.toUpperCase()}] ${latest.status}${latest.branch ? ` · ${latest.branch}` : ""}`;

          if (nextDbStatus !== prevDbStatus || liveNote !== ord.order_notes) {
            await client
              .from("orders")
              .update({
                status: nextDbStatus,
                order_notes: liveNote,
                updated_at: new Date().toISOString(),
              })
              .eq("id", ord.id)
              .eq("shop_id", shopId);
            updatedCount += 1;
          }
        }
      }
    }

    const res = NextResponse.json({
      synced: true,
      checked: candidates.length,
      updatedCount,
      provider: defaultProvider || "configured",
      syncedAt: new Date().toISOString(),
    });

    if (refreshedCookieValue) {
      res.cookies.set(VELO_AI_LIVE_COOKIE, refreshedCookieValue, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Live courier sync failed" },
      { status: 500 }
    );
  }
}
