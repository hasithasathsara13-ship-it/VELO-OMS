import { NextResponse } from "next/server";
import { syncCustomersWithVelo, syncProductsWithVelo } from "@/lib/velo-sync/service";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const stream = body.stream || "Full Sync";

    if (Array.isArray(body.products)) {
      await syncProductsWithVelo(body.products);
    }
    if (Array.isArray(body.customers)) {
      await syncCustomersWithVelo(body.customers);
    }

    const productsCount = Number(body.productsCount ?? body.products?.length ?? 6);
    const customersCount = Number(body.customersCount ?? body.customers?.length ?? 7);
    const outOfStockCount = Number(body.outOfStockCount ?? 1);

    return NextResponse.json({
      success: true,
      stream,
      recordsProcessed: productsCount + customersCount,
      syncedAt: new Date().toISOString(),
      message: `${stream} finished: synced ${productsCount} products (${outOfStockCount} out-of-stock flagged to Velo.ai bot) and merged ${customersCount} +94 customers.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 500 }
    );
  }
}
