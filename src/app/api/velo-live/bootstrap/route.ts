import { NextResponse } from "next/server";
import { normalizeSLPhone } from "@/lib/format";
import {
  buildCourierPartnerFromProvider,
  formatCourierDisplayName,
  formatVeloOrderNumber,
  mapVeloRawStatusToOms,
  normalizeCourierKey,
  parseVeloProductSummary,
} from "@/lib/velo-live/order-status";
import {
  encodeVeloLiveCookie,
  getAuthenticatedVeloClient,
  VELO_AI_LIVE_COOKIE,
} from "@/lib/velo-live/session";
import type {
  Category,
  CourierPartner,
  Customer,
  Order,
  OrderItem,
  Organization,
  Product,
  ProductVariant,
} from "@/types/oms";

/**
 * Extracts ONLY the couriers actually connected on this Velo.ai business
 * (checks multi-courier `connected_couriers[]`, top-level `courier_provider`,
 * secondary courier settings, AND distinct courier providers actively used on real orders).
 * Returns an empty array if the business has no connected couriers yet.
 */
function extractConnectedCouriersFromBusiness(
  bizRow: Record<string, unknown> | null,
  orderRows: ReadonlyArray<Record<string, unknown>> = []
): CourierPartner[] {
  const byKey = new Map<string, CourierPartner>();

  let parsedTmpl: Record<string, unknown> | null = null;
  const rawTmpl = bizRow?.delivery_message_template;
  if (typeof rawTmpl === "string" && rawTmpl.trim().startsWith("{")) {
    try {
      const p = JSON.parse(rawTmpl);
      if (p && typeof p === "object") parsedTmpl = p as Record<string, unknown>;
    } catch {
      parsedTmpl = null;
    }
  } else if (rawTmpl && typeof rawTmpl === "object") {
    parsedTmpl = rawTmpl as Record<string, unknown>;
  }

  // 1. Multi-courier array inside delivery_message_template JSON
  if (parsedTmpl && Array.isArray(parsedTmpl.connected_couriers)) {
    for (const rawEntry of parsedTmpl.connected_couriers) {
      if (!rawEntry || typeof rawEntry !== "object") continue;
      const entry = rawEntry as Record<string, unknown>;
      const rawId = String(entry.id ?? entry.courier_provider ?? entry.provider ?? "").trim();
      const key = normalizeCourierKey(rawId);
      if (!key || key === "unassigned") continue;
      if (entry.active === false) continue;
      const customLabel = typeof entry.label === "string" ? entry.label.trim() : undefined;
      byKey.set(
        key,
        buildCourierPartnerFromProvider(key, {
          customLabel,
          connectedFromVelo: true,
          isDefault: Boolean(entry.is_default),
        })
      );
    }
  }

  // 2. Always check legacy top-level courier columns (even when connected_couriers is empty [])
  const topProv = String(bizRow?.courier_provider ?? "").trim();
  const topKey = normalizeCourierKey(topProv);
  const topApiKey = String(bizRow?.courier_api_key ?? "").trim();
  const topMerchant = String(bizRow?.courier_merchant_id ?? "").trim();
  const topConnected =
    Boolean(topKey) &&
    topKey !== "unassigned" &&
    (bizRow?.courier_active === true ||
      Boolean(topApiKey) ||
      Boolean(topMerchant) ||
      (bizRow?.courier_active !== false && Boolean(topProv)));

  if (topConnected && !byKey.has(topKey)) {
    byKey.set(
      topKey,
      buildCourierPartnerFromProvider(topKey, {
        connectedFromVelo: true,
        isDefault: byKey.size === 0,
      })
    );
  }

  // 3. Optional secondary manual / SL Post courier toggle
  if (parsedTmpl && parsedTmpl.secondary_courier_enabled === true) {
    const secLabel =
      typeof parsedTmpl.secondary_courier_label === "string" && parsedTmpl.secondary_courier_label.trim()
        ? parsedTmpl.secondary_courier_label.trim()
        : "Manual Courier";
    const secKey = /sl\s*post/i.test(secLabel) ? "slpost" : "manual";
    if (!byKey.has(secKey)) {
      byKey.set(
        secKey,
        buildCourierPartnerFromProvider(secKey, {
          customLabel: secLabel,
          connectedFromVelo: true,
          isDefault: byKey.size === 0,
        })
      );
    }
  }

  // 4. Also include any distinct courier_provider actually dispatched on this shop's live orders
  for (const row of orderRows) {
    const rawOrderCourier = String(row.courier_provider ?? "").trim();
    if (!rawOrderCourier) continue;
    const key = normalizeCourierKey(rawOrderCourier);
    if (!key || key === "unassigned" || key === "custom") continue;
    if (!byKey.has(key)) {
      byKey.set(
        key,
        buildCourierPartnerFromProvider(key, {
          connectedFromVelo: true,
          isDefault: byKey.size === 0,
        })
      );
    }
  }

  const list = Array.from(byKey.values());
  if (list.length > 0 && !list.some((c) => c.isDefault)) {
    list[0].isDefault = true;
  }
  return list;
}

export const dynamic = "force-dynamic";

function extractCityFromAddress(address: string, explicitCity?: string | null): string {
  if (explicitCity && explicitCity.trim()) return explicitCity.trim();
  const knownCities = [
    "Colombo", "Dehiwala", "Mount Lavinia", "Maharagama", "Nugegoda", "Kotte", "Rajagiriya",
    "Moratuwa", "Kaduwela", "Malabe", "Battaramulla", "Gampaha", "Negombo", "Kadawatha",
    "Kelaniya", "Wattala", "Ja-Ela", "Kiribathgoda", "Panadura", "Kalutara", "Horana",
    "Kandy", "Peradeniya", "Matale", "Nuwara Eliya", "Galle", "Matara", "Hambantota",
    "Kurunegala", "Puttalam", "Chilaw", "Anuradhapura", "Polonnaruwa", "Ratnapura",
    "Kegalle", "Badulla", "Bandarawela", "Jaffna", "Trincomalee", "Batticaloa", "Ampara",
  ];
  const lower = address.toLowerCase();
  for (const c of knownCities) {
    if (lower.includes(c.toLowerCase())) return c;
  }
  const lines = address.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  return lines[lines.length - 1]?.slice(0, 32) || "Sri Lanka";
}

function mapVeloProductToOms(row: Record<string, unknown>, idx: number): Product {
  const id = String(row.id ?? `velo-prod-${idx}`);
  const name = String(row.name ?? "Unnamed Product").trim();
  const categoryName = String(row.category ?? "General").trim() || "General";
  const categoryId = `cat-${categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const basePrice = Number(row.discounted_price ?? row.price ?? 0) || 0;
  const meta = (row.metadata && typeof row.metadata === "object" ? row.metadata : {}) as Record<string, unknown>;
  const explicitCost = Number(row.cost_price ?? meta.cost_price ?? 0);
  const baseCost = explicitCost > 0 ? explicitCost : Math.round(basePrice * 0.58);
  const baseSku = String(row.sku ?? `SKU-${id.slice(0, 6).toUpperCase()}`);
  const baseStock =
    row.is_unlimited_stock === true
      ? 999
      : Math.max(0, Number(row.stock_count ?? row.stock ?? 0) || 0);

  const images = Array.isArray(row.images) ? row.images : [];
  const imageUrl =
    typeof images[0] === "string"
      ? images[0]
      : typeof row.image_url === "string"
        ? row.image_url
        : undefined;

  const rawVariants = Array.isArray(row.price_variants)
    ? row.price_variants
    : Array.isArray(row.variants)
      ? row.variants
      : [];

  const variantCosts =
    meta.variant_costs && typeof meta.variant_costs === "object"
      ? (meta.variant_costs as Record<string, number>)
      : {};

  const variants: ProductVariant[] =
    rawVariants.length > 0
      ? rawVariants.map((rv, vIdx) => {
          const obj = (rv && typeof rv === "object" ? rv : {}) as Record<string, unknown>;
          const label = String(obj.label ?? obj.name ?? `Option ${vIdx + 1}`);
          const vPrice = Number(obj.price ?? basePrice) || basePrice;
          const vExplicitCost = Number(variantCosts[label] ?? obj.cost_price ?? 0);
          const vCost = vExplicitCost > 0 ? vExplicitCost : Math.round(vPrice * 0.58);
          const isUnlimited = obj.is_unlimited_stock === true;
          const vStock = isUnlimited
            ? 999
            : Math.max(0, Number(obj.stock_count ?? obj.stock ?? 0) || 0);
          return {
            id: `${id}-v${vIdx}`,
            sku: String(obj.sku ?? `${baseSku}-${vIdx + 1}`),
            name: label,
            attributes:
              obj.attributes && typeof obj.attributes === "object"
                ? (obj.attributes as Record<string, string>)
                : {},
            costPrice: vCost,
            sellingPrice: vPrice,
            onHand: vStock,
            committed: 0,
            incoming: 0,
            lowStockThreshold: 5,
            imageUrl: typeof obj.image_url === "string" ? obj.image_url : undefined,
            isUnlimitedStock: isUnlimited,
            batches: [],
          };
        })
      : [
          {
            id: `${id}-v0`,
            sku: baseSku,
            name: "Standard",
            attributes: {},
            costPrice: baseCost,
            sellingPrice: basePrice,
            onHand: baseStock,
            committed: 0,
            incoming: 0,
            lowStockThreshold: 5,
            imageUrl,
            isUnlimitedStock: row.is_unlimited_stock === true,
            batches: [],
          },
        ];

  return {
    id,
    name,
    description: String(row.description ?? ""),
    categoryId,
    categoryName,
    brand: String(meta.brand ?? row.brand ?? ""),
    uom: String(meta.uom ?? "pcs"),
    imageUrl,
    taxEnabled: false,
    syncToVelo: true,
    archived: row.is_active === false,
    variants,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function GET() {
  try {
    const veloCtx = await getAuthenticatedVeloClient();
    if (!veloCtx) {
      return NextResponse.json({ connected: false, source: "none" }, { status: 200 });
    }

    const { client, session } = veloCtx;
    let refreshedCookieValue = veloCtx.refreshedCookieValue;
    let shopId = session.shopId;

    // 1. Load Business / Shop metadata (auto-healing shopId via owner_user_id if cookie had userId)
    let bizRow: Record<string, unknown> | null = null;
    const { data: bizById } = await client
      .from("businesses")
      .select("*")
      .eq("id", shopId)
      .maybeSingle();

    if (bizById && typeof bizById === "object") {
      bizRow = bizById as Record<string, unknown>;
    } else if (session.veloUserId) {
      const { data: bizByOwner } = await client
        .from("businesses")
        .select("*")
        .eq("owner_user_id", session.veloUserId)
        .maybeSingle();

      if (bizByOwner && typeof bizByOwner === "object") {
        bizRow = bizByOwner as Record<string, unknown>;
        if (typeof bizRow.id === "string" && bizRow.id !== shopId) {
          shopId = bizRow.id;
          const healedName =
            typeof bizRow.business_name === "string" && bizRow.business_name.trim()
              ? bizRow.business_name.trim()
              : session.businessName;
          refreshedCookieValue = encodeVeloLiveCookie({
            ...session,
            shopId,
            businessName: healedName,
          });
        }
      }
    }

    if (!bizRow) {
      const { data: shop } = await client
        .from("shops")
        .select("*")
        .eq("id", shopId)
        .maybeSingle();
      if (shop && typeof shop === "object") bizRow = shop as Record<string, unknown>;
    }

    const businessName =
      String(
        bizRow?.business_name || bizRow?.name || bizRow?.shop_name || session.businessName || "Velo Store"
      ).trim();
    const defaultCourier = formatCourierDisplayName(
      typeof bizRow?.courier_provider === "string" ? bizRow.courier_provider : ""
    );

    // 2. Load ALL real products for this shop
    const { data: prodRows } = await client
      .from("products")
      .select("*")
      .eq("shop_id", shopId)
      .order("created_at", { ascending: false })
      .limit(1000);

    const products: Product[] = (Array.isArray(prodRows) ? prodRows : []).map((r, i) =>
      mapVeloProductToOms(r as Record<string, unknown>, i)
    );

    // Build categories from real products
    const catMap = new Map<string, Category>();
    for (const p of products) {
      const existing = catMap.get(p.categoryId);
      if (existing) existing.productCount += 1;
      else {
        catMap.set(p.categoryId, {
          id: p.categoryId,
          name: p.categoryName,
          slug: p.categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          description: `Synced from ${businessName} Velo.ai catalog`,
          productCount: 1,
        });
      }
    }
    const categories = Array.from(catMap.values());

    // Build product lookup for COGS matching
    const productLookup = products.map((p) => ({
      lowerName: p.name.toLowerCase(),
      product: p,
      variant: p.variants[0],
    }));

    // 3. Load ALL real orders (paginated in chunks of 1000 up to 3000)
    const allOrderRows: Record<string, unknown>[] = [];
    for (let offset = 0; offset < 3000; offset += 1000) {
      const { data: batch, error: ordErr } = await client
        .from("orders")
        .select("*")
        .eq("shop_id", shopId)
        .order("created_at", { ascending: false })
        .range(offset, offset + 999);

      if (ordErr || !Array.isArray(batch) || batch.length === 0) break;
      allOrderRows.push(...(batch as Record<string, unknown>[]));
      if (batch.length < 1000) break;
    }

    // Map real Velo.ai orders into Velo OMS Order records using exact Velo.ai order numbers
    const orders: Order[] = allOrderRows.map((row) => {
      const rawId = String(row.id ?? "");
      const orderNumber = formatVeloOrderNumber(
        rawId,
        typeof row.order_number === "string" ? row.order_number : null
      );
      const rawNotes = typeof row.order_notes === "string" ? row.order_notes : "";
      const status = mapVeloRawStatusToOms(row.status, rawNotes);
      const total = Number(row.total_price ?? 0) || 0;
      const explicitDelivery =
        row.delivery_charge != null && Number(row.delivery_charge) > 0
          ? Number(row.delivery_charge)
          : 0;
      const discount = Number(row.discount_amount ?? 0) || 0;

      const rawAddress = String(
        row.delivery_address || row.delivery_street || "Address pending"
      ).trim();
      const firstLine = rawAddress.split(/\r?\n/)[0]?.trim() || "";
      const customerName = String(
        row.recipient_name ||
          row.customer_name ||
          (firstLine && !/\d/.test(firstLine) && firstLine.length < 48 ? firstLine : "WhatsApp Customer")
      ).trim();
      const rawPhone = String(row.recipient_phone || row.customer_phone || "").trim();
      const customerPhone = normalizeSLPhone(rawPhone);
      const city = extractCityFromAddress(
        rawAddress,
        typeof row.delivery_city === "string" ? row.delivery_city : null
      );

      const parsedItems = parseVeloProductSummary(row.product_name);
      const totalQty = parsedItems.reduce((s, i) => s + i.quantity, 0) || 1;
      const fallbackUnitPrice = Math.round(Math.max(0, total - explicitDelivery) / totalQty);

      const items: OrderItem[] =
        parsedItems.length > 0
          ? parsedItems.map((pi, idx) => {
              const matched = productLookup.find(
                (pl) =>
                  pl.lowerName.includes(pi.name.toLowerCase()) ||
                  pi.name.toLowerCase().includes(pl.lowerName)
              );
              const matchedVar =
                matched?.product.variants.find(
                  (v) => v.name.toLowerCase() === pi.variant.toLowerCase()
                ) || matched?.variant;
              const unitPrice = matchedVar?.sellingPrice || fallbackUnitPrice;
              const unitCost = matchedVar?.costPrice || Math.round(unitPrice * 0.58);
              return {
                id: `${rawId}-item-${idx}`,
                productId: matched?.product.id || `prod-unmapped-${idx}`,
                variantId: matchedVar?.id || `var-unmapped-${idx}`,
                sku: matchedVar?.sku || "VELO-ITEM",
                productName: pi.name,
                variantName: pi.variant,
                quantity: pi.quantity,
                unitPrice,
                unitCost,
                total: unitPrice * pi.quantity,
              };
            })
          : [
              {
                id: `${rawId}-item-0`,
                productId: "prod-summary",
                variantId: "var-summary",
                sku: "VELO-ORD",
                productName: String(row.product_name || "WhatsApp Order Item"),
                variantName: "Standard",
                quantity: 1,
                unitPrice: Math.max(0, total - explicitDelivery),
                unitCost: Math.round(Math.max(0, total - explicitDelivery) * 0.58),
                total: Math.max(0, total - explicitDelivery),
              },
            ];

      const itemsSum = items.reduce((s, it) => s + it.total, 0);
      // If delivery_charge wasn't saved separately, infer delivery fee when total > itemsSum (e.g. 1225 - 900 = 325)
      const deliveryFee =
        explicitDelivery > 0
          ? explicitDelivery
          : total > itemsSum && total - itemsSum <= 1500
            ? total - itemsSum
            : 0;
      const subtotal = Math.max(0, total + discount - deliveryFee);

      const productCost = items.reduce((s, it) => s + it.unitCost * it.quantity, 0);

      const rawPayMethod = String(row.payment_method || "COD").toLowerCase();
      const paymentMethod: Order["paymentMethod"] = rawPayMethod.includes("bank") || rawPayMethod.includes("transfer")
        ? "Bank Transfer"
        : rawPayMethod.includes("card")
          ? "Card"
          : rawPayMethod.includes("cash") && !rawPayMethod.includes("delivery") && !rawPayMethod.includes("cod")
            ? "Cash"
            : "COD";

      const rawPayStatus = String(row.payment_status || "").toLowerCase();
      const paymentStatus: Order["paymentStatus"] =
        status === "Delivered" || rawPayStatus === "paid"
          ? "Paid"
          : status === "Cancelled" || status === "Return"
            ? "Refunded"
            : rawPayStatus === "partial"
              ? "Partial"
              : "Pending";

      const createdAt = String(row.created_at || new Date().toISOString());
      const courierName = formatCourierDisplayName(
        typeof row.courier_provider === "string" && row.courier_provider
          ? row.courier_provider
          : typeof bizRow?.courier_provider === "string"
            ? bizRow.courier_provider
            : ""
      );

      const comments = rawNotes
        ? [
            {
              id: `note-${rawId}`,
              author: courierName !== "Unassigned" ? courierName : "Velo.ai",
              text: rawNotes.replace(/\[HIDE_PRODUCT\]/gi, "").trim(),
              createdAt: String(row.updated_at || createdAt),
            },
          ].filter((c) => Boolean(c.text))
        : [];

      return {
        id: rawId,
        orderNumber,
        branchId: "br-main",
        customerId: `cust-${customerPhone.replace(/\D/g, "") || rawId}`,
        customerName,
        customerPhone,
        deliveryAddress: rawAddress,
        city,
        district: city,
        orderDate: createdAt,
        deliveryDate: createdAt.slice(0, 10),
        subtotal,
        deliveryFee,
        discount,
        total,
        productCost,
        paymentStatus,
        paidAmount: paymentStatus === "Paid" ? total : 0,
        paymentMethod,
        status,
        source: "Velo AI",
        priority: status === "Re-Route",
        isDraft: false,
        handler: "Velo.ai Bot",
        courierPartner: courierName || defaultCourier,
        trackingNo: String(row.waybill_tracking_id || "").trim(),
        contactAttempts: 0,
        comments,
        items,
        notes: rawNotes.replace(/\[HIDE_PRODUCT\]/gi, "").trim() || undefined,
      };
    });

    // Reserve committed stock on active unshipped orders (Pending / Verified / Packed)
    const committedByProd = new Map<string, number>();
    for (const o of orders) {
      if (o.status === "Pending" || o.status === "Verified" || o.status === "Packed") {
        for (const it of o.items) {
          committedByProd.set(it.variantId, (committedByProd.get(it.variantId) || 0) + it.quantity);
        }
      }
    }
    for (const p of products) {
      for (const v of p.variants) {
        v.committed = committedByProd.get(v.id) || 0;
      }
    }

    // 4. Load real customers & enrich with live order counts + RTO metrics
    const { data: custRows } = await client
      .from("customers")
      .select("*")
      .eq("shop_id", shopId)
      .order("created_at", { ascending: false })
      .limit(2000);

    const customerByPhone = new Map<string, Customer>();
    for (const c of Array.isArray(custRows) ? (custRows as Record<string, unknown>[]) : []) {
      const phone = normalizeSLPhone(String(c.phone_number || c.phone || ""));
      if (!phone) continue;
      customerByPhone.set(phone, {
        id: String(c.id || `cust-${phone}`),
        name: String(c.name || c.customer_name || phone),
        phone,
        email: typeof c.email === "string" ? c.email : undefined,
        address: String(c.address || ""),
        city: String(c.city || "Sri Lanka"),
        district: String(c.city || "Sri Lanka"),
        totalOrders: 0,
        deliveredOrders: 0,
        returnedOrders: 0,
        totalSpent: 0,
        notes: typeof c.notes === "string" ? c.notes : undefined,
        syncedWithVelo: true,
        veloContactId: String(c.id || ""),
      });
    }

    for (const o of orders) {
      if (!o.customerPhone) continue;
      const existing = customerByPhone.get(o.customerPhone) || {
        id: o.customerId,
        name: o.customerName,
        phone: o.customerPhone,
        address: o.deliveryAddress,
        city: o.city,
        district: o.district,
        totalOrders: 0,
        deliveredOrders: 0,
        returnedOrders: 0,
        totalSpent: 0,
        syncedWithVelo: true,
      };
      if (existing.name === o.customerPhone && o.customerName !== "WhatsApp Customer") {
        existing.name = o.customerName;
      }
      if (!existing.address && o.deliveryAddress) existing.address = o.deliveryAddress;
      if (existing.city === "Sri Lanka" && o.city) existing.city = o.city;
      existing.totalOrders += 1;
      if (o.status === "Delivered") {
        existing.deliveredOrders += 1;
        existing.totalSpent += o.total;
      } else if (o.status === "Return") {
        existing.returnedOrders += 1;
      } else if (o.status !== "Cancelled") {
        existing.totalSpent += o.total;
      }
      if (!existing.lastOrderDate || o.orderDate > existing.lastOrderDate) {
        existing.lastOrderDate = o.orderDate.slice(0, 10);
      }
      customerByPhone.set(o.customerPhone, existing);
    }

    const customers = Array.from(customerByPhone.values()).sort(
      (a, b) => b.totalOrders - a.totalOrders || b.totalSpent - a.totalSpent
    );

    // 5. Real monthly WhatsApp messages sent count
    const periodMsgs = Number(bizRow?.billing_messages_used_period ?? 0);
    let msgCount = periodMsgs;
    if (!msgCount) {
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      const { count } = await client
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", shopId)
        .gte("created_at", monthStart.toISOString());
      msgCount = count ?? 0;
    }

    const organization: Partial<Organization> = {
      id: shopId,
      name: businessName,
      phone: String(bizRow?.courier_pickup_phone || bizRow?.whatsapp_number || "+94"),
      email: session.email,
      address: String(bizRow?.courier_pickup_address || "Sri Lanka"),
      city: String(
        typeof bizRow?.courier_pickup_address === "string" && bizRow.courier_pickup_address
          ? bizRow.courier_pickup_address.split(",").pop()?.trim() || "Colombo"
          : "Colombo"
      ),
      messagesSentThisMonth: msgCount,
    };

    const connectedCouriers = extractConnectedCouriersFromBusiness(bizRow, allOrderRows);

    const res = NextResponse.json({
      connected: true,
      source: "velo_ai_live",
      shopId,
      email: session.email,
      businessName,
      defaultCourier,
      courierActive: connectedCouriers.length > 0 || Boolean(bizRow?.courier_active || bizRow?.courier_api_key),
      connectedCouriers,
      organization,
      products,
      categories,
      orders,
      customers,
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
      { error: err instanceof Error ? err.message : "Failed to load live Velo.ai data" },
      { status: 500 }
    );
  }
}
