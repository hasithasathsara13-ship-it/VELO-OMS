import type { Order, OrderStatus } from "@/types/oms";

export const ALL_VELO_ORDER_STATUSES: OrderStatus[] = [
  "Pending",
  "Verified",
  "Packed",
  "At Dest. Warehouse",
  "Assigned to Driver",
  "Delivered",
  "Re-Route",
  "Rescheduled",
  "Return",
  "Cancelled",
];

/**
 * Formats order number identically to the Velo.ai WhatsApp Chatbot & API (`ORD-XXXXXXXX`).
 */
export function formatVeloOrderNumber(id: string | number, explicitOrderNo?: string | null): string {
  if (explicitOrderNo && explicitOrderNo.trim()) {
    return explicitOrderNo.trim().replace(/^#/, "");
  }
  const raw = String(id ?? "").trim();
  if (!raw) return "ORD-00000000";
  if (/^ORD-/i.test(raw)) return raw.toUpperCase();
  if (/^\d+$/.test(raw)) return `ORD-${raw}`;
  return `ORD-${raw.slice(0, 8).toUpperCase()}`;
}

/**
 * Classifies any raw Velo.ai / Sri Lankan courier status string into our exact
 * 10-stage Velo OMS pipeline (ported directly from Velo.ai `lib/orderStatus.ts`).
 */
export function mapVeloRawStatusToOms(
  rawStatus: unknown,
  orderNotes?: string | null
): OrderStatus {
  const s = String(rawStatus ?? "pending")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (s === "verified" || s === "confirmed") return "Verified";
  if (s === "packed" || s === "ready" || s === "in_progress") return "Packed";
  if (
    s === "at_destination_warehouse" ||
    s === "at_dest._warehouse" ||
    s === "at_dest_warehouse" ||
    s === "received_at_destination_warehouse" ||
    s === "dispatched_to_destination_warehouse" ||
    s === "in_transit"
  ) {
    return "At Dest. Warehouse";
  }
  if (
    s === "out_for_delivery" ||
    s === "outfordelivery" ||
    s === "assigned_to_driver" ||
    s === "assigned_to_destination_rider" ||
    s === "dispatched" ||
    s === "shipped" ||
    s === "handed_over"
  ) {
    return "Assigned to Driver";
  }
  if (
    s === "re_route" ||
    s === "reroute" ||
    s === "rerouted" ||
    s === "re_routed" ||
    s === "invalid_destination" ||
    s === "change_destination" ||
    s === "failed_to_deliver" ||
    s === "delivery_failed" ||
    s === "failed_delivery" ||
    s === "follow_up_needed" ||
    s.includes("invalid_destination")
  ) {
    return "Re-Route";
  }
  if (s === "rescheduled" || s.includes("reschedul")) return "Rescheduled";
  if (s === "delivered" || s === "completed" || s === "complete") return "Delivered";
  if (
    s === "returned" ||
    s === "return" ||
    s === "return_marked" ||
    s === "return_received" ||
    s === "rto" ||
    s.includes("return")
  ) {
    return "Return";
  }
  if (s === "cancelled" || s === "canceled" || s.includes("cancel")) {
    if (
      orderNotes &&
      !/invalid\s*destination/i.test(String(orderNotes)) &&
      /return(?:ed)?\s*(?:failed|to\s*(?:merchant|client|origin|warehouse|sorting))|branch\s*notified\s*to\s*return|\brto\b/i.test(
        String(orderNotes)
      )
    ) {
      return "Return";
    }
    return "Cancelled";
  }
  return "Pending";
}

/**
 * Converts a Velo OMS UI status back into Velo.ai's canonical database `orders.status` slug.
 */
export function mapOmsStatusToVeloDb(status: OrderStatus): string {
  switch (status) {
    case "Pending":
      return "pending";
    case "Verified":
      return "verified";
    case "Packed":
      return "packed";
    case "At Dest. Warehouse":
      return "at_destination_warehouse";
    case "Assigned to Driver":
      return "out_for_delivery";
    case "Delivered":
      return "delivered";
    case "Re-Route":
      return "re_route";
    case "Rescheduled":
      return "rescheduled";
    case "Return":
      return "returned";
    case "Cancelled":
      return "cancelled";
  }
}

export function isInDeliveryStatus(status: OrderStatus): boolean {
  return (
    status === "Packed" ||
    status === "At Dest. Warehouse" ||
    status === "Assigned to Driver" ||
    status === "Re-Route" ||
    status === "Rescheduled"
  );
}

export function isRevenueDeductedStatus(status: OrderStatus): boolean {
  return status === "Return" || status === "Cancelled";
}

export interface LiveFinancialSummary {
  totalOrders: number;
  activeOrdersCount: number;
  deliveredCount: number;
  inPipelineCount: number;
  returnedCount: number;
  cancelledCount: number;
  reRouteCount: number;
  rescheduledCount: number;
  grossBookings: number;
  returnedRevenue: number;
  cancelledRevenue: number;
  activeNetRevenue: number; // Gross - Returned - Cancelled
  deliveredRevenue: number; // Realized Delivered ONLY
  inPipelineRevenue: number;
  activeProductCost: number;
  deliveredProductCost: number;
  activeDeliveryCost: number;
  deliveredDeliveryCost: number;
  returnShippingLoss: number; // Courier fee lost on returned parcels
  returnRatePct: number;
}

/**
 * Single-source-of-truth P&L calculator matching Velo.ai `summarizeOrderFinancials`,
 * strictly deducting Returned & Cancelled orders and factoring Return shipping losses.
 */
export function summarizeOrderFinancials(orders: ReadonlyArray<Order>): LiveFinancialSummary {
  let deliveredCount = 0;
  let inPipelineCount = 0;
  let returnedCount = 0;
  let cancelledCount = 0;
  let reRouteCount = 0;
  let rescheduledCount = 0;

  let deliveredRevenue = 0;
  let inPipelineRevenue = 0;
  let returnedRevenue = 0;
  let cancelledRevenue = 0;

  let activeProductCost = 0;
  let deliveredProductCost = 0;
  let activeDeliveryCost = 0;
  let deliveredDeliveryCost = 0;
  let returnShippingLoss = 0;

  for (const o of orders) {
    if (o.isDraft) continue;
    const total = Number.isFinite(o.total) ? o.total : 0;
    const cogs = Number.isFinite(o.productCost) ? o.productCost : 0;
    const delivery = Number.isFinite(o.deliveryFee) ? o.deliveryFee : 0;

    if (o.status === "Return") {
      returnedCount += 1;
      returnedRevenue += total;
      // Returned parcels still cost the merchant the courier shipping charge
      returnShippingLoss += delivery > 0 ? delivery : 350;
    } else if (o.status === "Cancelled") {
      cancelledCount += 1;
      cancelledRevenue += total;
    } else if (o.status === "Delivered") {
      deliveredCount += 1;
      deliveredRevenue += total;
      deliveredProductCost += cogs;
      deliveredDeliveryCost += delivery;
      activeProductCost += cogs;
      activeDeliveryCost += delivery;
    } else {
      inPipelineCount += 1;
      inPipelineRevenue += total;
      activeProductCost += cogs;
      activeDeliveryCost += delivery;
      if (o.status === "Re-Route") reRouteCount += 1;
      if (o.status === "Rescheduled") rescheduledCount += 1;
    }
  }

  const activeNetRevenue = deliveredRevenue + inPipelineRevenue;
  const activeOrdersCount = deliveredCount + inPipelineCount;
  const grossBookings = activeNetRevenue + returnedRevenue + cancelledRevenue;
  const finalized = deliveredCount + returnedCount;
  const returnRatePct = finalized > 0 ? (returnedCount / finalized) * 100 : 0;

  return {
    totalOrders: activeOrdersCount + returnedCount + cancelledCount,
    activeOrdersCount,
    deliveredCount,
    inPipelineCount,
    returnedCount,
    cancelledCount,
    reRouteCount,
    rescheduledCount,
    grossBookings,
    returnedRevenue,
    cancelledRevenue,
    activeNetRevenue,
    deliveredRevenue,
    inPipelineRevenue,
    activeProductCost,
    deliveredProductCost,
    activeDeliveryCost,
    deliveredDeliveryCost,
    returnShippingLoss,
    returnRatePct,
  };
}

/**
 * Sri Lankan Courier Provider display name & direct live tracking URL resolver
 * (ported directly from Velo.ai `lib/courierProviders.ts`).
 */
const COURIER_TRACKING_BUILDERS: Record<string, { label: string; url: (wb: string) => string }> = {
  koombiyo: {
    label: "Koombiyo",
    url: (wb) => `https://koombiyodelivery.lk/track?id=${encodeURIComponent(wb)}`,
  },
  royal_express: {
    label: "Royal Express",
    url: (wb) => `https://royalexpress.lk/tracking?waybill=${encodeURIComponent(wb)}`,
  },
  island_express: {
    label: "IslandXpress",
    url: (wb) => `https://www.islandxpress.lk/tracking.html?trackingNo=${encodeURIComponent(wb)}`,
  },
  citypak: {
    label: "Citypak",
    url: (wb) => `https://citypak.lk/track?waybill=${encodeURIComponent(wb)}`,
  },
  domex: {
    label: "Domex",
    url: (wb) => `https://domex.lk/Track.php?waybill=${encodeURIComponent(wb)}`,
  },
  prompt_xpress: {
    label: "Prompt Xpress",
    url: (wb) => `https://www.promptxpress.lk/track/${encodeURIComponent(wb)}`,
  },
  pronto: {
    label: "Pronto Lanka",
    url: (wb) => `https://prontolanka.lk/track?waybill=${encodeURIComponent(wb)}`,
  },
  transexpress: {
    label: "Trans Express",
    url: (wb) => `https://transexpress.lk/track?waybill=${encodeURIComponent(wb)}`,
  },
  fardar: {
    label: "Fardar Express",
    url: (wb) => `https://fardarexpress.lk/track?waybill=${encodeURIComponent(wb)}`,
  },
  certis: {
    label: "Certis Lanka",
    url: (wb) => `https://certislanka.com/track?waybill=${encodeURIComponent(wb)}`,
  },
  slpost: {
    label: "SL Post",
    url: (wb) => `https://slpost.gov.lk/track?barcode=${encodeURIComponent(wb)}`,
  },
};

export function normalizeCourierKey(raw?: string | null): string {
  const c = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (!c) return "";
  if (c.includes("koombiyo")) return "koombiyo";
  if (c.includes("royal")) return "royal_express";
  if (c.includes("island") || c.includes("iexpress")) return "island_express";
  if (c.includes("citypak") || c.includes("city_pak")) return "citypak";
  if (c.includes("domex")) return "domex";
  if (c.includes("prompt")) return "prompt_xpress";
  if (c.includes("pronto")) return "pronto";
  if (c.includes("trans")) return "transexpress";
  if (c.includes("fardar")) return "fardar";
  if (c.includes("certis")) return "certis";
  if (c.includes("slpost") || c.includes("sl_post")) return "slpost";
  return c;
}

export function formatCourierDisplayName(raw?: string | null): string {
  const key = normalizeCourierKey(raw);
  if (!key) return "Unassigned";
  return COURIER_TRACKING_BUILDERS[key]?.label || String(raw || "Courier").trim();
}

export function getCourierTrackingUrl(courier?: string | null, trackingNo?: string | null): string | null {
  const wb = String(trackingNo ?? "").trim();
  if (!wb) return null;
  const key = normalizeCourierKey(courier);
  const entry = COURIER_TRACKING_BUILDERS[key];
  return entry ? entry.url(wb) : null;
}

/**
 * Parse Velo.ai `product_name` summary lines into structured item rows.
 */
export function parseVeloProductSummary(productNameRaw: unknown): Array<{
  name: string;
  quantity: number;
  variant: string;
}> {
  const raw = String(productNameRaw ?? "").trim();
  if (!raw) return [];
  const segments = raw
    .split(/\s*(?:\+|,|\n)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  return segments.map((seg) => {
    const qtyMatch =
      seg.match(/^(.*?)\s*[x×]\s*(\d+)\s*$/i) || seg.match(/^(\d+)\s*[x×]\s*(.*)$/i);
    let label = seg;
    let quantity = 1;
    if (qtyMatch) {
      if (/^\d+$/.test(qtyMatch[1])) {
        quantity = Math.max(1, Number(qtyMatch[1]));
        label = qtyMatch[2].trim();
      } else {
        label = qtyMatch[1].trim();
        quantity = Math.max(1, Number(qtyMatch[2]));
      }
    }
    const varMatch = label.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    if (varMatch) {
      return {
        name: varMatch[1].trim() || label,
        quantity,
        variant: varMatch[2].trim(),
      };
    }
    return {
      name: label,
      quantity,
      variant: "Standard",
    };
  });
}
