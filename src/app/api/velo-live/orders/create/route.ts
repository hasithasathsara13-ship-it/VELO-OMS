import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeSLPhone } from "@/lib/format";
import { formatVeloOrderNumber, normalizeCourierKey } from "@/lib/velo-live/order-status";
import { getAuthenticatedVeloClient, VELO_AI_LIVE_COOKIE } from "@/lib/velo-live/session";

const CreateOrderSchema = z.object({
  customerName: z.string().min(1),
  customerPhone: z.string().min(6),
  deliveryAddress: z.string().min(1),
  city: z.string().optional(),
  productSummary: z.string().min(1),
  total: z.number().min(0),
  deliveryFee: z.number().min(0).optional(),
  paymentMethod: z.string().optional(),
  courierPartner: z.string().optional(),
  notes: z.string().optional(),
});

/**
 * POST /api/velo-live/orders/create
 * Inserts a manually created OMS order directly into Velo.ai's `orders` table
 * so it receives a real Velo.ai UUID and canonical `ORD-XXXXXXXX` order number.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order fields" }, { status: 400 });
    }

    const veloCtx = await getAuthenticatedVeloClient();
    if (!veloCtx) {
      return NextResponse.json({ synced: false, reason: "Not signed in with Velo.ai" });
    }

    const { client, session, refreshedCookieValue } = veloCtx;
    const phone = normalizeSLPhone(parsed.data.customerPhone);
    const fullAddress = `${parsed.data.customerName}\n${parsed.data.deliveryAddress}${
      parsed.data.city && !parsed.data.deliveryAddress.toLowerCase().includes(parsed.data.city.toLowerCase())
        ? `, ${parsed.data.city}`
        : ""
    }`;

    const { data, error } = await client
      .from("orders")
      .insert({
        shop_id: session.shopId,
        customer_phone: phone.replace(/^\+/, ""),
        product_name: parsed.data.productSummary,
        total_price: parsed.data.total,
        delivery_charge: parsed.data.deliveryFee ?? 0,
        delivery_address: fullAddress,
        payment_method: parsed.data.paymentMethod || "COD",
        payment_status: parsed.data.paymentMethod === "COD" ? "pending" : "paid",
        status: "Pending",
        courier_provider: normalizeCourierKey(parsed.data.courierPartner) || null,
        order_notes: parsed.data.notes || null,
      })
      .select("id, created_at")
      .single();

    if (error || !data) {
      return NextResponse.json({ synced: false, error: error?.message || "Insert failed" }, { status: 500 });
    }

    const orderNumber = formatVeloOrderNumber(String(data.id));
    const res = NextResponse.json({
      synced: true,
      id: String(data.id),
      orderNumber,
      createdAt: data.created_at,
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
      { error: err instanceof Error ? err.message : "Failed to create order in Velo.ai" },
      { status: 500 }
    );
  }
}
