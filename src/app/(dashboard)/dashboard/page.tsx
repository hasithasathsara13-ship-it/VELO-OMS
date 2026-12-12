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
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { ageInDays, cn, formatLKR, formatSLDate } from "@/lib/format";
import { StatusPill, PaymentPill } from "@/components/ui/primitives";
import type { OrderStatus } from "@/types/oms";

const STATUS_CARDS: { status: OrderStatus; accent: string; dot: string }[] = [
  { status: "New", accent: "bg-[#EFF6FF] text-[#1D4ED8]", dot: "bg-[#2563EB]" },
  { status: "In Progress", accent: "bg-[#FFFBEB] text-[#B45309]", dot: "bg-[#F59E0B]" },
  { status: "Shipped", accent: "bg-[#E9F1FA] text-[#225EA8]", dot: "bg-[#2C72C9]" },
  { status: "Delivered", accent: "bg-[#ECFDF5] text-[#047857]", dot: "bg-[#10B981]" },
  { status: "Canceled", accent: "bg-[#F1F5F9] text-[#64748B]", dot: "bg-[#64748B]" },
  { status: "Return Marked", accent: "bg-[#FEF2F2] text-[#B91C1C]", dot: "bg-[#DC2626]" },
  { status: "Return Received", accent: "bg-[#F3ECFA] text-[#6C3DA3]", dot: "bg-[#8450BF]" },
];

export default function DashboardPage() {
  const router = useRouter();
  const { orders, products, customers, organization, activeBranchId, notify } = useOMS();
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || "");

  const scopedOrders = orders.filter(
    (o) => !o.isDraft && (activeBranchId === "all" || o.branchId === activeBranchId)
  );
  const validSalesOrders = scopedOrders.filter(
    (o) => o.status !== "Canceled" && o.status !== "Return Received"
  );

  const totalRevenue = validSalesOrders.reduce((sum, o) => sum + o.total, 0);
  const totalOrdersCount = scopedOrders.length;
  const totalVariants = products.reduce((sum, p) => sum + p.variants.length, 0);
  const lowStockCount = products
    .flatMap((p) => p.variants)
    .filter((v) => {
      const avail = Math.max(0, v.onHand - v.committed);
      return avail <= v.lowStockThreshold;
    }).length;

  const delayedOrders = scopedOrders
    .filter((o) => ["Shipped", "Out for Delivery", "Follow-up Needed", "Return Marked"].includes(o.status))
    .map((o) => ({ order: o, age: ageInDays(o.orderDate) }))
    .sort((a, b) => b.age - a.age);

  const oldestDelayed = delayedOrders[0];

  const veloAiCount = scopedOrders.filter((o) => o.source === "Velo AI").length;
  const manualCount = scopedOrders.length - veloAiCount;
  const veloSharePct = scopedOrders.length > 0 ? Math.round((veloAiCount / scopedOrders.length) * 100) : 70;

  return (
    <div className="space-y-5">
      {/* ROW 1 KPI CARDS (3 Columns) with MoM % Trend Badges */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="velo-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
              Total Revenue
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF5] text-[#047857]">
              <TrendingUp className="w-3 h-3" /> ↑ 14.8% vs last mo
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-[28px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {formatLKR(totalRevenue)}
            </span>
            <span className="text-xs text-[#64748B] flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
              {validSalesOrders.length} active orders
            </span>
          </div>
        </div>

        <div className="velo-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
              Total Orders
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF5] text-[#047857]">
              <TrendingUp className="w-3 h-3" /> ↑ 8.2% vs last mo
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-[28px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {totalOrdersCount}
            </span>
            <span className="text-xs text-[#64748B] flex items-center gap-1">
              <ShoppingBag className="w-3.5 h-3.5 text-[#2563EB]" />
              {veloAiCount} via Velo.ai
            </span>
          </div>
        </div>

        <div className="velo-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
              Total Customers
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF2F2] text-[#B91C1C]">
              <TrendingDown className="w-3 h-3" /> ↓ 1.4% RTO rate
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-[28px] font-bold tracking-tight text-[#0F172A] tabular-nums">
              {(2013 + customers.length).toLocaleString("en-LK")}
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
            <span className="text-xs text-[#64748B]">• synced to Velo.ai</span>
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
            <span className="font-medium uppercase tracking-wider text-[11px]">Low Stock Items</span>
            <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{lowStockCount}</span>
            <span className="text-xs text-[#B45309] font-medium">• needs restock</span>
          </div>
        </Link>

        <div className="velo-card p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span className="font-medium uppercase tracking-wider text-[11px]">WhatsApp / SMS Sent</span>
            <MessageCircle className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">
              {organization.messagesSentThisMonth}
            </span>
            <span className="text-xs text-[#10B981]">• this month</span>
          </div>
        </div>
      </div>

      {/* MAIN ASYMMETRIC GRID MATCHING THE UPLOADED UI SCREENSHOT */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT COLUMN (8/12): Orders by Status + Live Orders Table */}
        <div className="xl:col-span-8 space-y-5">
          {/* Interactive Clickable Orders by Status Panel */}
          <div className="velo-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">Orders by Status</h2>
                <p className="text-xs text-[#64748B]">Click any stage to jump straight to filtered orders</p>
              </div>
              <Link
                href="/orders"
                className="text-xs font-medium text-[#2563EB] hover:underline flex items-center gap-1"
              >
                All orders <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {STATUS_CARDS.map((card) => {
                const count = scopedOrders.filter((o) =>
                  card.status === "Shipped"
                    ? o.status === "Shipped" || o.status === "Out for Delivery" || o.status === "Follow-up Needed"
                    : o.status === card.status
                ).length;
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

          {/* Live Orders Spotlight Table with warm peach selected row */}
          <div className="velo-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#0F172A]">Recent Orders</h2>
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
                    <th className="py-2.5 px-3">Order & Customer</th>
                    <th className="py-2.5 px-3">Channel</th>
                    <th className="py-2.5 px-3">Payment</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {scopedOrders.slice(0, 6).map((order) => {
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
                                .join("")}
                            </div>
                            <div>
                              <div className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
                                <span>#{order.orderNumber}</span>
                                <span className="font-medium">{order.customerName}</span>
                              </div>
                              <div className="text-xs text-[#64748B]">
                                {order.city} • {order.customerPhone}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full",
                              order.source === "Velo AI"
                                ? "bg-[#0F172A] text-white"
                                : "bg-[#F1F5F9] text-[#475569]"
                            )}
                          >
                            {order.source === "Velo AI" && <Sparkles className="w-3 h-3 text-[#60A5FA]" />}
                            {order.source}
                          </span>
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
                          <div className="text-[11px] text-[#64748B]">{formatSLDate(order.deliveryDate)}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Bottom bar showing Order Source Distribution (like "Where owners live" bar in screenshot) */}
            <div className="mt-5 pt-4 border-t border-[#EEF2F7]">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-[#0F172A]">Order capture channel</span>
                <span className="text-[#64748B]">{scopedOrders.length} orders</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#EEF2F7] overflow-hidden flex gap-1">
                <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${veloSharePct}%` }} />
                <div className="h-full bg-[#93C5FD] rounded-full" style={{ width: `${100 - veloSharePct}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-[#64748B]">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#2563EB]" /> Velo.ai WhatsApp ({veloAiCount})
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#93C5FD]" /> Manual & Phone ({manualCount})
                  </span>
                </div>
                <span className="text-[11px] text-[#94A3B8]">Real-time sync enabled</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (4/12): Subscription/Fulfillment Mix + Dark COD Follow-up Ladder */}
        <div className="xl:col-span-4 space-y-5">
          {/* Subscription & Usage Banner Card */}
          <div className="velo-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F172A]">{organization.plan}</h3>
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#F5F7FB] text-[#64748B]">
                Active Plan
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              Real-time Velo.ai WhatsApp automation & multi-branch OMS quota
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#64748B]">Monthly Orders</span>
                  <span className="font-semibold tabular-nums">
                    {scopedOrders.length} / {organization.monthlyOrderLimit}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EEF2F7] overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] rounded-full"
                    style={{ width: `${Math.max(12, Math.round((scopedOrders.length / organization.monthlyOrderLimit) * 100))}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#64748B]">WhatsApp Status Alerts</span>
                  <span className="font-semibold tabular-nums">
                    {organization.messagesSentThisMonth} / {organization.monthlyMessageLimit}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EEF2F7] overflow-hidden">
                  <div
                    className="h-full bg-[#10B981] rounded-full"
                    style={{ width: `${Math.max(14, Math.round((organization.messagesSentThisMonth / organization.monthlyMessageLimit) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="mt-4 p-3 rounded-2xl bg-[#F8FAFC] border border-[#EEF2F7] text-[11px] text-[#64748B]">
              Out-of-stock SKUs are automatically paused inside your Velo.ai chatbot to prevent overselling.
            </div>
          </div>

          {/* SIGNATURE DARK ESPRESSO CARD — COD Follow-up Ladder (Matches screenshot's dark right card!) */}
          <div className="velo-card-dark p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                    COD Follow-up Ladder
                    <span className="text-sm font-normal text-[#94A3B8]">{delayedOrders.length}</span>
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Automated escalation when a COD parcel isn&apos;t delivered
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

              {/* Orange milestone progress bar */}
              <div className="mt-5">
                {oldestDelayed && (
                  <div className="inline-block px-3 py-1 rounded-full bg-[#2563EB] text-white text-[11px] font-semibold mb-2">
                    #{oldestDelayed.order.orderNumber} {oldestDelayed.order.customerName} • {oldestDelayed.age}d
                  </div>
                )}
                <div className="h-1.5 w-full rounded-full bg-[#1E293B] relative overflow-hidden">
                  <div className="h-full w-2/3 bg-gradient-to-r from-[#2563EB] to-[#60A5FA] rounded-full" />
                </div>
                <div className="flex justify-between text-[10px] text-[#94A3B8] mt-1.5">
                  <span>Day 0</span>
                  <span>Day 3</span>
                  <span>Day 7</span>
                  <span>Day 14+</span>
                </div>
              </div>

              {/* Escalation Steps */}
              <div className="mt-4 space-y-2">
                <div className="bg-[#131C31] border border-[#24324D] rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <MessageCircle className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span className="text-xs text-[#94A3B8]">Day 0</span>
                    <span className="text-xs font-medium text-white">Velo.ai Shipped WhatsApp</span>
                  </div>
                  <span className="text-[11px] text-[#34D399] flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Done
                  </span>
                </div>

                <div className="bg-[#131C31] border border-[#24324D] rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span className="text-xs text-[#94A3B8]">Day 3</span>
                    <span className="text-xs font-medium text-white">Auto Reminder via Velo.ai</span>
                  </div>
                  <span className="text-[11px] text-[#34D399] flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Done
                  </span>
                </div>

                <div className="bg-[#131C31] border border-[#2563EB] rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <PhoneCall className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span className="text-xs text-[#94A3B8]">Day 7</span>
                    <span className="text-xs font-medium text-white">Call courier & customer</span>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-white text-[#0F172A] font-semibold">
                    Due Today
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
                      {oldestDelayed.order.courierPartner} #{oldestDelayed.order.trackingNo} • {formatLKR(oldestDelayed.order.total)}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() =>
                    notify(
                      `Sent Velo.ai WhatsApp follow-up to ${oldestDelayed.order.customerName} (${oldestDelayed.order.customerPhone})`
                    )
                  }
                  className="w-full py-2.5 rounded-full bg-white hover:bg-[#EFF6FF] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Follow up {oldestDelayed.order.customerName.split(" ")[0]} on Velo.ai
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
