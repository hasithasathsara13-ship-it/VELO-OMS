"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  MessageCircle,
  ArrowUpRight,
  Package,
  Layers,
  ShoppingBag,
  Users,
  Sparkles,
  CheckCircle2,
  Clock,
  PhoneCall,
  Send,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { ageInDays, cn, formatLKR, formatSLDate } from "@/lib/format";
import {
  isInDeliveryStatus,
  summarizeOrderFinancials,
} from "@/lib/velo-live/order-status";
import { StatusPill, PaymentPill } from "@/components/ui/primitives";
import type { OrderStatus } from "@/types/oms";

const STATUS_CARDS: { status: OrderStatus; dot: string }[] = [
  { status: "Pending", dot: "bg-[#2563EB]" },
  { status: "Verified", dot: "bg-[#06B6D4]" },
  { status: "Packed", dot: "bg-[#F59E0B]" },
  { status: "At Dest. Warehouse", dot: "bg-[#4F46E5]" },
  { status: "Assigned to Driver", dot: "bg-[#0284C7]" },
  { status: "Delivered", dot: "bg-[#10B981]" },
  { status: "Re-Route", dot: "bg-[#EA580C]" },
  { status: "Rescheduled", dot: "bg-[#7C3AED]" },
  { status: "Return", dot: "bg-[#EF4444]" },
  { status: "Cancelled", dot: "bg-[#64748B]" },
];

export default function DashboardPage() {
  const router = useRouter();
  const {
    orders,
    products,
    customers,
    couriers,
    organization,
    activeBranchId,
    loadingLiveData,
    isLiveVeloConnected,
    refreshLiveVeloData,
    syncLiveCouriers,
    notify,
  } = useOMS();
  const [selectedOrderId, setSelectedOrderId] = useState<string>("");
  const [syncingCouriers, setSyncingCouriers] = useState(false);

  const scopedOrders = orders.filter(
    (o) => !o.isDraft && (activeBranchId === "all" || o.branchId === activeBranchId)
  );
  const financials = summarizeOrderFinancials(scopedOrders, couriers);

  const totalVariants = products.reduce((sum, p) => sum + p.variants.length, 0);
  const lowStockCount = products
    .flatMap((p) => p.variants)
    .filter((v) => {
      const avail = Math.max(0, v.onHand - v.committed);
      return avail <= v.lowStockThreshold;
    }).length;

  const delayedOrders = scopedOrders
    .filter((o) => isInDeliveryStatus(o.status))
    .map((o) => ({ order: o, age: ageInDays(o.orderDate) }))
    .sort((a, b) => b.age - a.age);

  const oldestDelayed = delayedOrders[0];
  const deliveredSharePct =
    financials.totalOrders > 0
      ? Math.round((financials.deliveredCount / financials.totalOrders) * 100)
      : 0;
  const activePipelinePct =
    financials.totalOrders > 0
      ? Math.round((financials.inPipelineCount / financials.totalOrders) * 100)
      : 0;
  const returnedPct =
    financials.totalOrders > 0
      ? Math.round(((financials.returnedCount + financials.cancelledCount) / financials.totalOrders) * 100)
      : 0;

  const handleCourierSync = async () => {
    setSyncingCouriers(true);
    await syncLiveCouriers();
    setSyncingCouriers(false);
  };

  return (
    <div className="space-y-5">
      {/* Live Velo.ai Status Banner */}
      {loadingLiveData && (
        <div className="velo-card px-5 py-3.5 flex items-center gap-3 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] border-[#BFDBFE]">
          <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
          Loading live orders, products, customers &amp; courier statuses from Velo.ai...
        </div>
      )}

      {!loadingLiveData && !isLiveVeloConnected && scopedOrders.length === 0 && (
        <div className="velo-card p-5 flex flex-wrap items-center justify-between gap-4 border-[#BFDBFE] bg-[#EFF6FF]/60">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Connect Your Velo.ai Business Account to Load Live Data
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Sign in with your Velo.ai WhatsApp business email &amp; password (or connect under Settings → Velo.ai Connect) to pull all real orders, products, customers, and live courier tracking.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/settings?tab=velo"
              className="px-4 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
            >
              Connect Velo.ai
            </Link>
            <button
              onClick={() => void refreshLiveVeloData(false)}
              className="px-3.5 py-2 rounded-full bg-white border border-[#CBD5E1] text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>
      )}

      {/* ROW 1 KPI CARDS (3 Columns) — Real Financials Strictly Deducting Returns & Cancels */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="velo-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
              Net Revenue (Returns Deducted)
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF5] text-[#047857]">
              <TrendingUp className="w-3 h-3" /> Delivered: {formatLKR(financials.deliveredRevenue)}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-[28px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {formatLKR(financials.activeNetRevenue)}
            </span>
            <span className="text-xs text-[#DC2626] font-medium tabular-nums">
              -{formatLKR(financials.returnedRevenue + financials.cancelledRevenue)} deducted
            </span>
          </div>
        </div>

        <div className="velo-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
              Total Orders
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EFF6FF] text-[#1D4ED8]">
              {financials.activeOrdersCount} active • {financials.deliveredCount} delivered
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-[28px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {financials.totalOrders.toLocaleString("en-LK")}
            </span>
            <span className="text-xs text-[#64748B] flex items-center gap-1">
              <ShoppingBag className="w-3.5 h-3.5 text-[#2563EB]" />
              {financials.returnedCount} returns • {financials.cancelledCount} cancelled
            </span>
          </div>
        </div>

        <div className="velo-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
              Total Customers
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold",
                financials.returnRatePct > 15
                  ? "bg-[#FEF2F2] text-[#B91C1C]"
                  : "bg-[#ECFDF5] text-[#047857]"
              )}
            >
              <TrendingDown className="w-3 h-3" /> {financials.returnRatePct.toFixed(1)}% RTO rate
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-[28px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {customers.length.toLocaleString("en-LK")}
            </span>
            <span className="text-xs text-[#64748B] flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#2563EB]" />
              +94 CRM synced
            </span>
          </div>
        </div>
      </div>

      {/* ROW 2 KPI CARDS (4 Columns) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="velo-card p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span className="font-medium uppercase tracking-wider text-[11px]">Total Products</span>
            <Package className="w-4 h-4 text-[#64748B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{products.length}</span>
            <span className="text-xs text-[#64748B]">• live Velo.ai catalog</span>
          </div>
        </div>

        <div className="velo-card p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span className="font-medium uppercase tracking-wider text-[11px]">Product Variants</span>
            <Layers className="w-4 h-4 text-[#64748B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{totalVariants}</span>
            <span className="text-xs text-[#64748B]">• active SKUs</span>
          </div>
        </div>

        <Link href="/inventory/stock" className="velo-card p-4 hover:border-[#F59E0B] transition-colors block">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span className="font-medium uppercase tracking-wider text-[11px]">Low / Out of Stock</span>
            <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{lowStockCount}</span>
            <span className="text-xs text-[#B45309] font-medium">• needs restock</span>
          </div>
        </Link>

        <div className="velo-card p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span className="font-medium uppercase tracking-wider text-[11px]">WhatsApp Sent</span>
            <MessageCircle className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">
              {organization.messagesSentThisMonth.toLocaleString("en-LK")}
            </span>
            <span className="text-xs text-[#10B981]">• this month</span>
          </div>
        </div>
      </div>

      {/* MAIN ASYMMETRIC GRID */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT COLUMN (8/12): All 10 Velo.ai Order Stages + Live Recent Orders */}
        <div className="xl:col-span-8 space-y-5">
          <div className="velo-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Orders by Pipeline Stage (Live Velo.ai Sync)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Click any stage to filter orders — matches your Velo.ai WhatsApp Orders page
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void handleCourierSync()}
                  disabled={syncingCouriers}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={cn("w-3.5 h-3.5", syncingCouriers && "animate-spin")} />
                  Sync Live Couriers
                </button>
                <Link
                  href="/orders"
                  className="text-xs font-medium text-[#2563EB] hover:underline flex items-center gap-1"
                >
                  All orders <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {STATUS_CARDS.map((card) => {
                const count = scopedOrders.filter((o) => o.status === card.status).length;
                return (
                  <button
                    key={card.status}
                    onClick={() => router.push(`/orders?status=${encodeURIComponent(card.status)}`)}
                    className="group text-left bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] hover:border-[#BFDBFE] rounded-2xl p-3 transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className={cn("h-2 w-2 rounded-full", card.dot)} />
                      <ArrowUpRight className="w-3 h-3 text-[#94A3B8] group-hover:text-[#2563EB]" />
                    </div>
                    <div className="text-xl font-bold text-[#0F172A] mt-2 tabular-nums">{count}</div>
                    <div className="text-[11px] font-medium text-[#64748B] leading-tight mt-0.5 truncate">
                      {card.status}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Recent Orders Table */}
          <div className="velo-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#0F172A]">Recent Live Orders</h2>
                <span className="text-xs text-[#64748B]">{scopedOrders.length}</span>
              </div>
              <Link
                href="/orders"
                className="px-3.5 py-1.5 rounded-full bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B]"
              >
                Open Orders Desk
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF2F7] text-[11px] font-medium text-[#94A3B8] uppercase tracking-wider">
                    <th className="py-2.5 px-3">Order &amp; Customer</th>
                    <th className="py-2.5 px-3">Courier &amp; Waybill</th>
                    <th className="py-2.5 px-3">Payment</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {scopedOrders.slice(0, 8).map((order) => {
                    const isSelected = order.id === selectedOrderId;
                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className={cn(
                          "transition-colors cursor-pointer",
                          isSelected ? "bg-[#EFF6FF]" : "hover:bg-[#F8FAFC]"
                        )}
                      >
                        <td className="py-3 px-3 rounded-l-xl">
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-full bg-[#E2E8F0] text-[#475569] text-xs font-semibold flex items-center justify-center shrink-0">
                              {order.customerName
                                .split(" ")
                                .map((w) => w[0])
                                .slice(0, 2)
                                .join("")
                                .toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
                                <span className="font-mono text-xs text-[#2563EB]">{order.orderNumber}</span>
                                <span className="font-medium truncate">{order.customerName}</span>
                              </div>
                              <div className="text-xs text-[#64748B] truncate">
                                {order.city} • {order.customerPhone}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-xs font-medium text-[#0F172A]">{order.courierPartner}</div>
                          <div className="text-[11px] font-mono text-[#64748B]">{order.trackingNo || "No waybill yet"}</div>
                        </td>
                        <td className="py-3 px-3">
                          <PaymentPill status={order.paymentStatus} />
                        </td>
                        <td className="py-3 px-3">
                          <StatusPill status={order.status} />
                        </td>
                        <td className="py-3 px-3 text-right rounded-r-xl">
                          <div className="text-sm font-semibold text-[#0F172A] tabular-nums">
                            {formatLKR(order.total)}
                          </div>
                          <div className="text-[11px] text-[#64748B]">{formatSLDate(order.orderDate)}</div>
                        </td>
                      </tr>
                    );
                  })}
                  {scopedOrders.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-xs text-[#64748B]">
                        No orders loaded yet. Sign in with your Velo.ai business account to pull all live orders.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Order Outcome Breakdown Bar */}
            <div className="mt-5 pt-4 border-t border-[#EEF2F7]">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-[#0F172A]">Fulfillment Outcome Mix</span>
                <span className="text-[#64748B]">{financials.totalOrders} orders</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#EEF2F7] overflow-hidden flex gap-0.5">
                <div className="h-full bg-[#10B981] rounded-l-full" style={{ width: `${deliveredSharePct}%` }} />
                <div className="h-full bg-[#2563EB]" style={{ width: `${activePipelinePct}%` }} />
                <div className="h-full bg-[#EF4444] rounded-r-full" style={{ width: `${returnedPct}%` }} />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Delivered ({financials.deliveredCount})
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#2563EB]" /> In Pipeline ({financials.inPipelineCount})
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Returned/Cancelled ({financials.returnedCount + financials.cancelledCount})
                  </span>
                </div>
                <span className="text-[11px] text-[#94A3B8]">Auto-syncs every 45s</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (4/12): Financial Snapshot + Dark COD Follow-up Ladder */}
        <div className="xl:col-span-4 space-y-5">
          <div className="velo-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F172A]">P&amp;L Deductions Summary</h3>
              <Link href="/profit-and-loss" className="text-xs font-semibold text-[#2563EB] hover:underline">
                Full P&amp;L →
              </Link>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Gross Bookings ({financials.totalOrders} total)</span>
                <span className="font-semibold tabular-nums">{formatLKR(financials.grossBookings)}</span>
              </div>
              <div className="flex justify-between text-[#DC2626]">
                <span>Less: Returns ({financials.returnedCount})</span>
                <span className="font-semibold tabular-nums">-{formatLKR(financials.returnedRevenue)}</span>
              </div>
              <div className="flex justify-between text-[#DC2626]">
                <span>Less: Cancelled ({financials.cancelledCount})</span>
                <span className="font-semibold tabular-nums">-{formatLKR(financials.cancelledRevenue)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#EEF2F7] font-semibold text-[#0F172A]">
                <span>Active Net Bookings ({financials.activeOrdersCount})</span>
                <span className="tabular-nums">{formatLKR(financials.activeNetRevenue)}</span>
              </div>
              <div className="flex justify-between text-[#64748B]">
                <span>Less: In-Pipeline ({financials.inPipelineCount} in transit)</span>
                <span className="font-medium tabular-nums">-{formatLKR(financials.inPipelineRevenue)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#EEF2F7] text-sm font-bold text-[#047857]">
                <span>Delivered Revenue ({financials.deliveredCount})</span>
                <span className="tabular-nums">{formatLKR(financials.deliveredRevenue)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-dashed border-[#E2E8F0] text-[#DC2626]">
                <span>RTO Courier Loss (Expense)</span>
                <span className="font-semibold tabular-nums">-{formatLKR(financials.returnShippingLoss)}</span>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-[#EEF2F7] text-[11px] text-[#64748B] flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
              Returned &amp; cancelled orders are automatically excluded from Net Revenue &amp; P&amp;L.
            </div>
          </div>

          {/* Dark COD Follow-up Ladder */}
          <div className="velo-card-dark p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                    COD Follow-up Ladder
                    <span className="text-sm font-normal text-[#94A3B8]">{delayedOrders.length}</span>
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Live parcels awaiting final COD delivery
                  </p>
                </div>
                <Link
                  href="/delivery"
                  className="h-8 w-8 rounded-full bg-white text-[#0F172A] flex items-center justify-center hover:bg-[#EFF6FF] transition-colors shrink-0"
                  title="Open Delivery Management"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="mt-5">
                {oldestDelayed ? (
                  <div className="inline-block px-3 py-1 rounded-full bg-[#2563EB] text-white text-[11px] font-semibold mb-2">
                    {oldestDelayed.order.orderNumber} {oldestDelayed.order.customerName} • {oldestDelayed.age}d
                  </div>
                ) : (
                  <div className="inline-block px-3 py-1 rounded-full bg-[#10B981]/20 text-[#34D399] text-[11px] font-semibold mb-2">
                    All parcels on schedule
                  </div>
                )}
                <div className="h-1.5 w-full rounded-full bg-[#1E293B] relative overflow-hidden">
                  <div className="h-full w-2/3 bg-gradient-to-r from-[#2563EB] to-[#60A5FA] rounded-full" />
                </div>
                <div className="flex justify-between text-[10px] text-[#94A3B8] mt-1.5">
                  <span>Packed</span>
                  <span>Warehouse</span>
                  <span>Driver</span>
                  <span>Delivered</span>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <div className="bg-[#131C31] border border-[#24324D] rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <MessageCircle className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span className="text-xs font-medium text-white">Re-Route Alerts</span>
                  </div>
                  <span className="text-[11px] text-[#F59E0B] font-semibold tabular-nums">
                    {financials.reRouteCount} parcels
                  </span>
                </div>

                <div className="bg-[#131C31] border border-[#24324D] rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span className="text-xs font-medium text-white">Rescheduled</span>
                  </div>
                  <span className="text-[11px] text-[#93C5FD] font-semibold tabular-nums">
                    {financials.rescheduledCount} parcels
                  </span>
                </div>

                <div className="bg-[#131C31] border border-[#2563EB] rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <PhoneCall className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span className="text-xs font-medium text-white">In-Transit Queue</span>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-white text-[#0F172A] font-semibold tabular-nums">
                    {delayedOrders.length} active
                  </span>
                </div>
              </div>
            </div>

            {oldestDelayed && (
              <div className="mt-5 pt-4 border-t border-[#1E293B] space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-[#1E293B] text-[#93C5FD] font-bold text-xs flex items-center justify-center">
                    {oldestDelayed.order.customerName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {oldestDelayed.order.customerName} • {oldestDelayed.order.city}
                    </div>
                    <div className="text-[11px] text-[#94A3B8] truncate">
                      {oldestDelayed.order.courierPartner} {oldestDelayed.order.trackingNo || "No WB"} • {formatLKR(oldestDelayed.order.total)}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() =>
                    notify(
                      `Opened Velo.ai follow-up for ${oldestDelayed.order.orderNumber} (${oldestDelayed.order.customerPhone})`
                    )
                  }
                  className="w-full py-2.5 rounded-full bg-white hover:bg-[#EFF6FF] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Follow up {oldestDelayed.order.customerName.split(" ")[0]}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
