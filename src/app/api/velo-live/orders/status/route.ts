import { NextResponse } from "next/server";
import { z } from "zod";
import { mapOmsStatusToVeloDb, normalizeCourierKey } from "@/lib/velo-live/order-status";
import { getAuthenticatedVeloClient, VELO_AI_LIVE_COOKIE } from "@/lib/velo-live/session";
import type { OrderStatus } from "@/types/oms";

const UpdateOrderSchema = z.object({
  orderId: z.string().min(1),
  status: z.string().optional(),
  trackingNo: z.string().optional(),
  courierPartner: z.string().optional(),
  paymentStatus: z.string().optional(),
  notes: z.string().optional(),
});

/**
 * Persists order status, courier provider, waybill tracking ID, or notes
 * directly back into the signed-in merchant's live Velo.ai `orders` table.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = UpdateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order update payload" }, { status: 400 });
    }

    const veloCtx = await getAuthenticatedVeloClient();
    if (!veloCtx) {
      return NextResponse.json({ synced: false, reason: "Not signed in with Velo.ai session" });
    }

    const { client, session, refreshedCookieValue } = veloCtx;
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.status) {
      patch.status = mapOmsStatusToVeloDb(parsed.data.status as OrderStatus);
    }
    if (parsed.data.trackingNo !== undefined) {
      patch.waybill_tracking_id = parsed.data.trackingNo.trim() || null;
      if (parsed.data.trackingNo.trim()) {
        patch.courier_dispatched_at = new Date().toISOString();
      }
    }
    if (parsed.data.courierPartner !== undefined) {
      patch.courier_provider = normalizeCourierKey(parsed.data.courierPartner) || parsed.data.courierPartner;
    }
    if (parsed.data.paymentStatus !== undefined) {
      patch.payment_status = parsed.data.paymentStatus.toLowerCase();
    }
    if (parsed.data.notes !== undefined) {
      patch.order_notes = parsed.data.notes;
    }

    const { error } = await client
      .from("orders")
      .update(patch)
      .eq("id", parsed.data.orderId)
      .eq("shop_id", session.shopId);

    if (error) {
      return NextResponse.json({ synced: false, error: error.message }, { status: 500 });
    }

    const res = NextResponse.json({
      synced: true,
      orderId: parsed.data.orderId,
      patch,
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
      { error: err instanceof Error ? err.message : "Failed to update live Velo.ai order" },
      { status: 500 }
    );
  }
}
