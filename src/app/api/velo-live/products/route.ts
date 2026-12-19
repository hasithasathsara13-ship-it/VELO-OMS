import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedVeloClient, VELO_AI_LIVE_COOKIE } from "@/lib/velo-live/session";

const VariantInputSchema = z.object({
  name: z.string().min(1),
  sku: z.string().optional(),
  sellingPrice: z.number().min(0),
  costPrice: z.number().min(0).optional(),
  onHand: z.number().int().min(0),
});

const CreateProductSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  categoryName: z.string().optional(),
  brand: z.string().optional(),
  uom: z.string().optional(),
  variants: z.array(VariantInputSchema).min(1),
});

const UpdateProductSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  categoryName: z.string().optional(),
  brand: z.string().optional(),
  uom: z.string().optional(),
  archived: z.boolean().optional(),
});

/**
 * POST /api/velo-live/products — Creates a new product directly in Velo.ai's `products` table
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid product data" }, { status: 400 });
    }

    const veloCtx = await getAuthenticatedVeloClient();
    if (!veloCtx) {
      return NextResponse.json({ synced: false, reason: "Not signed in with Velo.ai" });
    }

    const { client, session, refreshedCookieValue } = veloCtx;
    const { name, description, categoryName, brand, uom, variants } = parsed.data;

    const totalStock = variants.reduce((s, v) => s + v.onHand, 0);
    const basePrice = variants[0]?.sellingPrice ?? 0;
    const hasMultiple = variants.length > 1 || variants[0]?.name !== "Default";
    const variantCosts: Record<string, number> = {};
    variants.forEach((v) => {
      if (v.costPrice !== undefined) variantCosts[v.name] = v.costPrice;
    });

    const insertRow = {
      shop_id: session.shopId,
      name: name.trim(),
      description: description?.trim() || "",
      category: categoryName?.trim() || "General",
      sku: variants[0]?.sku || null,
      price: basePrice,
      stock_count: totalStock,
      is_unlimited_stock: false,
      is_active: true,
      price_variants: hasMultiple
        ? variants.map((v) => ({
            label: v.name,
            price: v.sellingPrice,
            stock_count: v.onHand,
            is_unlimited_stock: false,
          }))
        : null,
      metadata: {
        brand: brand || "",
        uom: uom || "pcs",
        cost_price: variants[0]?.costPrice ?? Math.round(basePrice * 0.58),
        variant_costs: variantCosts,
      },
    };

    const { data, error } = await client
      .from("products")
      .insert(insertRow)
      .select("id")
      .single();

    if (error) {
      return NextResponse.json({ synced: false, error: error.message }, { status: 500 });
    }

    const res = NextResponse.json({ synced: true, productId: data.id });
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
      { error: err instanceof Error ? err.message : "Failed to create product in Velo.ai" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/velo-live/products — Updates product metadata or active/archived state in Velo.ai
 */
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const parsed = UpdateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid product update payload" }, { status: 400 });
    }

    const veloCtx = await getAuthenticatedVeloClient();
    if (!veloCtx) {
      return NextResponse.json({ synced: false, reason: "Not signed in with Velo.ai" });
    }

    const { client, session } = veloCtx;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (parsed.data.name !== undefined) patch.name = parsed.data.name.trim();
    if (parsed.data.description !== undefined) patch.description = parsed.data.description;
    if (parsed.data.categoryName !== undefined) patch.category = parsed.data.categoryName;
    if (parsed.data.archived !== undefined) patch.is_active = !parsed.data.archived;

    const { error } = await client
      .from("products")
      .update(patch)
      .eq("id", parsed.data.productId)
      .eq("shop_id", session.shopId);

    if (error) {
      return NextResponse.json({ synced: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ synced: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update product" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/velo-live/products?id=... — Removes product from Velo.ai
 */
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id")?.trim();
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const veloCtx = await getAuthenticatedVeloClient();
    if (!veloCtx) {
      return NextResponse.json({ synced: false, reason: "Not signed in with Velo.ai" });
    }

    const { client, session } = veloCtx;
    const { error } = await client
      .from("products")
      .delete()
      .eq("id", id)
      .eq("shop_id", session.shopId);

    if (error) {
      return NextResponse.json({ synced: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ synced: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete product" },
      { status: 500 }
    );
  }
}
