import { NextResponse } from "next/server";
import { handleInboundVeloOrder, pushOrderStatusToVelo, verifyVeloWebhookSignature } from "@/lib/velo-sync/service";

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-velo-signature");

    if (!verifyVeloWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const eventType = payload.event as string;

    if (eventType === "order.confirmed" || payload.items) {
      const order = await handleInboundVeloOrder({
        velo_order_id: payload.velo_order_id,
        customer_name: payload.customer_name || "WhatsApp Customer",
        customer_phone: payload.customer_phone || "+94770000000",
        address: payload.address || "Address pending",
        city: payload.city || "Colombo",
        district: payload.district,
        items: payload.items || [],
        delivery_fee: payload.delivery_fee,
        payment_method: payload.payment_method,
        notes: payload.notes,
      });

      return NextResponse.json({
        received: true,
        event: "order.confirmed",
        order,
        stockReserved: true,
      });
    }

    if (eventType === "order.status_push") {
      const result = await pushOrderStatusToVelo(payload);
      return NextResponse.json({ received: true, ...result });
    }

    return NextResponse.json({ received: true, event: eventType || "ping" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 400 }
    );
  }
}
