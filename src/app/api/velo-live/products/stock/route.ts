import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedVeloClient, VELO_AI_LIVE_COOKIE } from "@/lib/velo-live/session";

const VariantStockPatchSchema = z.object({
  variantName: z.string().min(1),
  onHand: z.number().int().min(0).max(10_000_000).optional(),
  sellingPrice: z.number().min(0).optional(),
  costPrice: z.number().min(0).optional(),
  isUnlimitedStock: z.boolean().optional(),
});

const StockUpdateSchema = z.object({
  productId: z.string().min(1),
  variants: z.array(VariantStockPatchSchema).min(1),
});

interface VeloPriceVariant {
  label: string;
  price: number;
  stock_count?: number | null;
  is_unlimited_stock?: boolean | null;
  image_url?: string | null;
  [key: string]: unknown;
}

/**
 * POST /api/velo-live/products/stock
 * Bi-directionally updates variant & global stock_count / selling price directly in Velo.ai's
 * `products` table so the WhatsApp AI chatbot immediately reflects the live inventory.
 * Preserves all existing variant photos (`image_url`) and untouched variant fields.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = StockUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid stock update payload" },
        { status: 400 }
      );
    }

    const veloCtx = await getAuthenticatedVeloClient();
    if (!veloCtx) {
      return NextResponse.json({ synced: false, reason: "Not signed in with Velo.ai session" });
    }

    const { client, session, refreshedCookieValue } = veloCtx;
    const { productId, variants: requestedVariants } = parsed.data;

    // 1. Fetch existing product from Velo.ai so we NEVER clobber variant photos or unrelated variants
    const { data: existing, error: fetchErr } = await client
      .from("products")
      .select("*")
      .eq("id", productId)
      .eq("shop_id", session.shopId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { synced: false, error: fetchErr?.message || "Product not found in Velo.ai" },
        { status: 404 }
      );
    }

    const existingRow = existing as Record<string, unknown>;
    const existingMeta =
      existingRow.metadata && typeof existingRow.metadata === "object"
        ? { ...(existingRow.metadata as Record<string, unknown>) }
        : {};
    const existingCosts =
      existingMeta.variant_costs && typeof existingMeta.variant_costs === "object"
        ? { ...(existingMeta.variant_costs as Record<string, number>) }
        : {};

    const rawPriceVariants = Array.isArray(existingRow.price_variants)
      ? (existingRow.price_variants as VeloPriceVariant[])
      : [];

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (rawPriceVariants.length > 0) {
      const nextVariants = rawPriceVariants.map((v) => {
        const match = requestedVariants.find(
          (rv) => rv.variantName.trim().toLowerCase() === String(v.label || "").trim().toLowerCase()
        );
        if (!match) return { ...v };

        const updated: VeloPriceVariant = { ...v };
        if (match.onHand !== undefined) {
          updated.stock_count = match.onHand;
          if (match.isUnlimitedStock === undefined) {
            updated.is_unlimited_stock = false;
          }
        }
        if (match.isUnlimitedStock !== undefined) {
          updated.is_unlimited_stock = match.isUnlimitedStock;
        }
        if (match.sellingPrice !== undefined) {
          updated.price = match.sellingPrice;
        }
        if (match.costPrice !== undefined) {
          existingCosts[String(v.label || match.variantName)] = match.costPrice;
        }
        return updated;
      });

      const derivedTotalStock = nextVariants.reduce((sum, v) => {
        if (v.is_unlimited_stock) return sum;
        const qty = Number(v.stock_count ?? 0);
        return sum + (Number.isFinite(qty) && qty > 0 ? qty : 0);
      }, 0);

      const allUnlimited = nextVariants.every((v) => v.is_unlimited_stock === true);
      patch.price_variants = nextVariants;
      patch.stock_count = derivedTotalStock;
      patch.is_unlimited_stock = allUnlimited;
    } else {
      // Single-variant product (no price_variants array)
      const first = requestedVariants[0];
      if (first.onHand !== undefined) {
        patch.stock_count = first.onHand;
        patch.is_unlimited_stock = first.isUnlimitedStock ?? false;
      }
      if (first.sellingPrice !== undefined) {
        patch.price = first.sellingPrice;
      }
      if (first.costPrice !== undefined) {
        existingMeta.cost_price = first.costPrice;
      }
    }

    if (Object.keys(existingCosts).length > 0) {
      existingMeta.variant_costs = existingCosts;
    }
    patch.metadata = existingMeta;

    const { error: updateErr } = await client
      .from("products")
      .update(patch)
      .eq("id", productId)
      .eq("shop_id", session.shopId);

    if (updateErr) {
      return NextResponse.json({ synced: false, error: updateErr.message }, { status: 500 });
    }

    const res = NextResponse.json({
      synced: true,
      productId,
      totalStock: patch.stock_count,
      updatedAt: patch.updated_at,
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
      { error: err instanceof Error ? err.message : "Failed to sync stock to Velo.ai" },
      { status: 500 }
    );
  }
}
