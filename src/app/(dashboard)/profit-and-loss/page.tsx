"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Plus, Download, Truck } from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDate, todaySLISO, toSLDateISO } from "@/lib/format";
import {
  resolveOrderCourierCost,
  summarizeOrderFinancials,
} from "@/lib/velo-live/order-status";
import { Button, Input, Select } from "@/components/ui/primitives";
import { downloadExcelSheet } from "@/lib/excel";
import type { Expense, OtherIncome } from "@/types/oms";

const PERIOD_TABS = [
  "All Time",
  "Daily",
  "Weekly",
  "Monthly",
  "Quarterly",
  "Yearly",
] as const;

export default function ProfitAndLossPage() {
  const {
    orders,
    couriers,
    expenses,
    otherIncome,
    bankAccounts,
    activeBranchId,
    addExpense,
    addOtherIncome,
    notify,
  } = useOMS();

  const [period, setPeriod] = useState<(typeof PERIOD_TABS)[number]>("All Time");
  const [basis, setBasis] = useState<"delivered" | "active">("delivered");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Quick-log Income & Expense states
  const [expCat, setExpCat] = useState<Expense["category"]>("Meta / Facebook Ads");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expBankId, setExpBankId] = useState(bankAccounts[0]?.id || "");

  const [incCat, setIncCat] = useState<OtherIncome["category"]>("Commission");
  const [incDesc, setIncDesc] = useState("");
  const [incAmount, setIncAmount] = useState("");
  const [incBankId, setIncBankId] = useState(bankAccounts[0]?.id || "");

  // Compute active SLST date window once so Orders, Expenses, and Other Income all share the exact same filter
  const { minIso, maxIso } = useMemo(() => {
    const today = todaySLISO();
    let startIso = fromDate;
    if (!startIso && period !== "All Time") {
      const [y, m, d] = today.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      if (period === "Daily") {
        startIso = today;
      } else if (period === "Weekly") {
        dt.setUTCDate(dt.getUTCDate() - 6);
        startIso = dt.toISOString().slice(0, 10);
      } else if (period === "Monthly") {
        startIso = `${y}-${String(m).padStart(2, "0")}-01`;
      } else if (period === "Quarterly") {
        dt.setUTCMonth(dt.getUTCMonth() - 3);
        startIso = dt.toISOString().slice(0, 10);
      } else if (period === "Yearly") {
        dt.setUTCFullYear(dt.getUTCFullYear() - 1);
        startIso = dt.toISOString().slice(0, 10);
      }
    }
    return { minIso: startIso, maxIso: toDate };
  }, [period, fromDate, toDate]);

  // Scope orders by branch + SLST period/date range
  const scopedOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.isDraft) return false;
      if (activeBranchId !== "all" && o.branchId !== activeBranchId) return false;
      const d = toSLDateISO(o.orderDate);
      if (minIso && d < minIso) return false;
      if (maxIso && d > maxIso) return false;
      return true;
    });
  }, [orders, activeBranchId, minIso, maxIso]);

  // Scope expenses & other income to the EXACT same SLST period/date range (+ branch for expenses)
  const scopedExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (activeBranchId !== "all" && e.branchId !== activeBranchId) return false;
      const d = toSLDateISO(e.date);
      if (minIso && d < minIso) return false;
      if (maxIso && d > maxIso) return false;
      return true;
    });
  }, [expenses, activeBranchId, minIso, maxIso]);

  const scopedOtherIncome = useMemo(() => {
    return otherIncome.filter((i) => {
      const d = toSLDateISO(i.date);
      if (minIso && d < minIso) return false;
      if (maxIso && d > maxIso) return false;
      return true;
    });
  }, [otherIncome, minIso, maxIso]);

  const financials = useMemo(
    () => summarizeOrderFinancials(scopedOrders, couriers),
    [scopedOrders, couriers]
  );

  const summary = useMemo(() => {
    const realizedRevenue =
      basis === "delivered" ? financials.deliveredRevenue : financials.activeNetRevenue;
    const productCost =
      basis === "delivered" ? financials.deliveredProductCost : financials.activeProductCost;
    const deliveryCost =
      basis === "delivered" ? financials.deliveredDeliveryCost : financials.activeDeliveryCost;
    const returnShippingLoss = financials.returnShippingLoss;
    const grossProfit = realizedRevenue - productCost - deliveryCost - returnShippingLoss;
    const totalOtherIncome = scopedOtherIncome.reduce((s, i) => s + i.amount, 0);
    const totalExpenses = scopedExpenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit + totalOtherIncome - totalExpenses;
    const paymentsReceived = scopedOrders
      .filter((o) => o.status !== "Return" && o.status !== "Cancelled")
      .reduce((s, o) => s + o.paidAmount, 0);

    return {
      grossBookings: financials.grossBookings,
      returnedRevenue: financials.returnedRevenue,
      cancelledRevenue: financials.cancelledRevenue,
      activeNetRevenue: financials.activeNetRevenue,
      inPipelineRevenue: financials.inPipelineRevenue,
      returnShippingLoss,
      orderTotal: realizedRevenue,
      productCost,
      deliveryCost,
      grossProfit,
      totalOtherIncome,
      totalExpenses,
      netProfit,
      paymentsReceived,
    };
  }, [financials, basis, scopedOtherIncome, scopedExpenses, scopedOrders]);

  // Day-by-day ledger strictly deducting Returned & Cancelled orders and Return Shipping Loss (SLST dates)
  const dailyRows = useMemo(() => {
    const map = new Map<
      string,
      {
        date: string;
        grossBookings: number;
        returnsDeducted: number;
        inPipeline: number;
        orderTotal: number;
        productCost: number;
        deliveryCost: number;
        returnShippingLoss: number;
        otherIncome: number;
        expenses: number;
      }
    >();

    const touch = (dateStr: string) => {
      const d = toSLDateISO(dateStr);
      if (!map.has(d)) {
        map.set(d, {
          date: d,
          grossBookings: 0,
          returnsDeducted: 0,
          inPipeline: 0,
          orderTotal: 0,
          productCost: 0,
          deliveryCost: 0,
          returnShippingLoss: 0,
          otherIncome: 0,
          expenses: 0,
        });
      }
      return map.get(d)!;
    };

    scopedOrders.forEach((o) => {
      const row = touch(o.orderDate);
      const courierCost = resolveOrderCourierCost(o, couriers);
      row.grossBookings += o.total;
      if (o.status === "Return") {
        row.returnsDeducted += o.total;
        row.returnShippingLoss += courierCost.returnCharge;
      } else if (o.status === "Cancelled") {
        row.returnsDeducted += o.total;
      } else if (o.status === "Delivered") {
        row.orderTotal += o.total;
        row.productCost += o.productCost;
        row.deliveryCost += courierCost.deliveryCharge;
      } else {
        row.inPipeline += o.total;
        if (basis === "active") {
          row.orderTotal += o.total;
          row.productCost += o.productCost;
          row.deliveryCost += courierCost.deliveryCharge;
        }
      }
    });

    scopedOtherIncome.forEach((i) => {
      touch(i.date).otherIncome += i.amount;
    });
    scopedExpenses.forEach((e) => {
      touch(e.date).expenses += e.amount;
    });

    return Array.from(map.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((r) => {
        const gross = r.orderTotal - r.productCost - r.deliveryCost - r.returnShippingLoss;
        const net = gross + r.otherIncome - r.expenses;
        return { ...r, grossProfit: gross, netProfit: net };
      });
  }, [scopedOrders, couriers, basis, scopedOtherIncome, scopedExpenses]);

  const handleLogExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!amt || amt <= 0) return;
    const bank = bankAccounts.find((b) => b.id === expBankId);
    addExpense({
      date: todaySLISO(),
      category: expCat,
      description: expDesc || expCat,
      amount: amt,
      bankAccountId: bank?.id || "cash",
      bankAccountName: bank?.bankName || "Operating Cash",
      branchId: activeBranchId === "all" ? "br-main" : activeBranchId,
    });
    setExpDesc("");
    setExpAmount("");
  };

  const handleLogIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(incAmount);
    if (!amt || amt <= 0) return;
    const bank = bankAccounts.find((b) => b.id === incBankId);
    addOtherIncome({
      date: todaySLISO(),
      category: incCat,
      description: incDesc || incCat,
      amount: amt,
      bankAccountId: bank?.id || "cash",
      bankAccountName: bank?.bankName || "Operating Cash",
    });
    setIncDesc("");
    setIncAmount("");
  };

  const handleDownloadPnL = () => {
    downloadExcelSheet(
      `Velo-OMS-Profit-and-Loss-${todaySLISO()}`,
      "Daily P&L",
      dailyRows.map((r) => ({
        Date: formatSLDate(r.date),
        "Gross Bookings (LKR)": r.grossBookings,
        "Returns & Cancels Deducted (LKR)": -r.returnsDeducted,
        "In-Pipeline / Not Delivered (LKR)": basis === "delivered" ? -r.inPipeline : 0,
        "Recognized Revenue (LKR)": r.orderTotal,
        "Product Cost COGS (LKR)": -r.productCost,
        "Delivery Cost (LKR)": -r.deliveryCost,
        "Return Shipping Loss (LKR)": -r.returnShippingLoss,
        "Gross Profit (LKR)": r.grossProfit,
        "Other Income (LKR)": r.otherIncome,
        "Operating Expenses (LKR)": -r.expenses,
        "Net Profit (LKR)": r.netProfit,
      }))
    );
    notify("Profit & Loss Excel report downloaded");
  };

  return (
    <div className="space-y-5">
      {/* Period Tabs + Basis Toggle + Date Pickers */}
      <div className="velo-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {PERIOD_TABS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setPeriod(t);
                setFromDate("");
                setToDate("");
              }}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer",
                period === t
                  ? "bg-[#0F172A] text-white"
                  : "bg-[#F8FAFC] text-[#475569] hover:bg-[#EEF2F7]"
              )}
            >
              {t}
            </button>
          ))}

          <div className="h-4 w-px bg-[#E2E8F0] mx-1" />

          <button
            onClick={() => setBasis("delivered")}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer",
              basis === "delivered"
                ? "bg-[#2563EB] text-white"
                : "bg-[#EFF6FF] text-[#1D4ED8]"
            )}
          >
            Delivered Only ({financials.deliveredCount})
          </button>
          <button
            onClick={() => setBasis("active")}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer",
              basis === "active"
                ? "bg-[#2563EB] text-white"
                : "bg-[#EFF6FF] text-[#1D4ED8]"
            )}
          >
            All Active Orders ({financials.activeOrdersCount})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-36 py-1.5 text-xs" />
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-36 py-1.5 text-xs" />
          <Button size="sm" variant="primary" onClick={handleDownloadPnL}>
            <Download className="w-3.5 h-3.5" /> Excel
          </Button>
        </div>
      </div>

      {/* 7 Summary Metric Cards (with Returns & Return Loss explicitly visible) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        {[
          { label: basis === "delivered" ? "DELIVERED REVENUE" : "ACTIVE REVENUE", value: summary.orderTotal, tone: "neutral" },
          { label: "RETURNS DEDUCTED", value: -(summary.returnedRevenue + summary.cancelledRevenue), tone: "red" },
          { label: "PRODUCT COST (COGS)", value: -summary.productCost, tone: "red" },
          { label: "DELIVERY + RTO LOSS", value: -(summary.deliveryCost + summary.returnShippingLoss), tone: "red" },
          { label: "GROSS PROFIT", value: summary.grossProfit, tone: summary.grossProfit >= 0 ? "green" : "red" },
          { label: "EXPENSES", value: -summary.totalExpenses, tone: "red" },
          { label: "NET PROFIT", value: summary.netProfit, tone: summary.netProfit >= 0 ? "green" : "red" },
        ].map((card) => (
          <div key={card.label} className="velo-card p-3.5">
            <div className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">{card.label}</div>
            <div
              className={cn(
                "mt-2 text-base font-bold tabular-nums",
                card.tone === "green" && "text-[#047857]",
                card.tone === "red" && "text-[#DC2626]",
                card.tone === "neutral" && "text-[#0F172A]"
              )}
            >
              {formatLKR(card.value)}
            </div>
          </div>
        ))}
      </div>

      {/* Breakdown Ledger + Quick Income & Expense Side Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 velo-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EEF2F7]">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Real-Time P&amp;L Statement (Returns &amp; Cancellations Deducted)
              </h2>
              <div className="text-xs text-[#64748B] mt-0.5">
                {basis === "delivered" ? "Realized Cash Basis" : "Active Pipeline Basis"} •{" "}
                {financials.returnRatePct.toFixed(1)}% RTO •{" "}
                {financials.rateCardMatchedOrders > 0
                  ? `${financials.rateCardMatchedOrders.toLocaleString("en-LK")} orders priced via Courier Rate Cards`
                  : "Using order delivery charges (add Courier Rate Cards in Settings)"}
              </div>
            </div>
            <Link
              href="/settings?tab=couriers"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold transition-colors"
            >
              <Truck className="w-3.5 h-3.5" />
              Edit Courier Rates ({couriers.length})
            </Link>
          </div>

          <div className="divide-y divide-[#F1F5F9] text-sm">
            {[
              { label: `Gross bookings (All ${financials.totalOrders} orders incl. returns & cancels)`, val: summary.grossBookings, tone: "muted" },
              { label: `Less: Returned orders deducted (${financials.returnedCount} orders)`, val: -summary.returnedRevenue, tone: "red" },
              { label: `Less: Cancelled orders deducted (${financials.cancelledCount} orders)`, val: -summary.cancelledRevenue, tone: "red" },
              ...(basis === "delivered"
                ? [
                    { label: `Active net bookings (${financials.activeOrdersCount} non-returned/non-cancelled)`, val: summary.activeNetRevenue, bold: true },
                    { label: `Less: In-pipeline / not yet delivered (${financials.inPipelineCount} orders)`, val: -summary.inPipelineRevenue, tone: "muted" },
                    { label: `Recognized Delivered Revenue (${financials.deliveredCount} delivered orders)`, val: summary.orderTotal, bold: true },
                  ]
                : [
                    { label: `Recognized Active Revenue (${financials.activeOrdersCount} active orders)`, val: summary.orderTotal, bold: true },
                  ]),
              { label: "Less: Product cost (COGS)", val: -summary.productCost, tone: "red" },
              { label: "Less: Courier & Delivery fees (recognized orders)", val: -summary.deliveryCost, tone: "red" },
              { label: `Less: Return shipping loss (${financials.returnedCount} returned parcels)`, val: -summary.returnShippingLoss, tone: "red" },
              { label: "Gross profit", val: summary.grossProfit, bold: true, tone: summary.grossProfit >= 0 ? "green" : "red" },
              { label: "Add: Other income", val: summary.totalOtherIncome, tone: "green" },
              { label: "Less: Operating expenses (Ads, Packaging, Salaries, Rent)", val: -summary.totalExpenses, tone: "red" },
              { label: "Net profit", val: summary.netProfit, bold: true, highlight: true, tone: summary.netProfit >= 0 ? "green" : "red" },
            ].map((line) => (
              <div
                key={line.label}
                className={cn(
                  "flex items-center justify-between py-2.5 px-3 rounded-xl",
                  line.highlight && "bg-[#EFF6FF] mt-2"
                )}
              >
                <span className={cn(line.bold ? "font-semibold text-[#0F172A]" : "text-[#475569]")}>
                  {line.label}
                </span>
                <span
                  className={cn(
                    "tabular-nums",
                    line.bold ? "font-bold" : "font-medium",
                    line.tone === "green" && "text-[#047857]",
                    line.tone === "red" && "text-[#DC2626]",
                    line.tone === "muted" && "text-[#64748B]"
                  )}
                >
                  {formatLKR(line.val)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Log Side Panels */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleLogExpense} className="velo-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">+ Add Operating Expense</h3>
              <span className="text-[11px] text-[#DC2626] font-medium">Deducts from Net Profit</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Select value={expCat} onChange={(e) => setExpCat(e.target.value as Expense["category"])}>
                <option value="Meta / Facebook Ads">Meta / Facebook Ads</option>
                <option value="Packaging">Packaging</option>
                <option value="Salaries">Salaries</option>
                <option value="Rent">Rent</option>
                <option value="Utilities">Utilities</option>
                <option value="Courier Adjustments">Courier Adjustments</option>
                <option value="Software & Tools">Software &amp; Tools</option>
                <option value="Other">Other</option>
              </Select>
              <Select value={expBankId} onChange={(e) => setExpBankId(e.target.value)}>
                <option value="">Operating Cash</option>
                {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.bankName}</option>)}
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <Input value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder="Description..." className="col-span-2" />
              <Input type="number" required value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="Rs Amount" />
            </div>
            <Button type="submit" variant="primary" size="sm" className="w-full">
              <Plus className="w-3.5 h-3.5" /> Add expense
            </Button>
          </form>

          <form onSubmit={handleLogIncome} className="velo-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">+ Add Other Income</h3>
              <span className="text-[11px] text-[#047857] font-medium">Adds to Net Profit</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Select value={incCat} onChange={(e) => setIncCat(e.target.value as OtherIncome["category"])}>
                <option value="Commission">Commission</option>
                <option value="Bank Interest">Bank Interest</option>
                <option value="Scrap / Packaging Sale">Scrap / Packaging Sale</option>
                <option value="Other">Other</option>
              </Select>
              <Select value={incBankId} onChange={(e) => setIncBankId(e.target.value)}>
                <option value="">Operating Cash</option>
                {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.bankName}</option>)}
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <Input value={incDesc} onChange={(e) => setIncDesc(e.target.value)} placeholder="Description..." className="col-span-2" />
              <Input type="number" required value={incAmount} onChange={(e) => setIncAmount(e.target.value)} placeholder="Rs Amount" />
            </div>
            <Button type="submit" variant="secondary" size="sm" className="w-full">
              <Plus className="w-3.5 h-3.5" /> Add income
            </Button>
          </form>
        </div>
      </div>

      {/* Daily Totals Table */}
      <div className="velo-card p-5 overflow-x-auto">
        <h3 className="text-base font-semibold text-[#0F172A] mb-3">Daily P&amp;L Breakdown</h3>
        <table className="w-full text-left text-xs min-w-[900px]">
          <thead>
            <tr className="border-b border-[#EEF2F7] text-[#94A3B8] uppercase">
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3 text-right">Gross Bookings</th>
              <th className="py-2.5 px-3 text-right">Returns &amp; Cancels</th>
              {basis === "delivered" && <th className="py-2.5 px-3 text-right">In-Pipeline</th>}
              <th className="py-2.5 px-3 text-right">Recognized Rev.</th>
              <th className="py-2.5 px-3 text-right">Product Cost</th>
              <th className="py-2.5 px-3 text-right">Delivery + RTO Loss</th>
              <th className="py-2.5 px-3 text-right">Expenses</th>
              <th className="py-2.5 px-3 text-right">Net Profit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {dailyRows.map((row) => (
              <tr key={row.date} className="hover:bg-[#F8FAFC]">
                <td className="py-3 px-3 font-semibold text-[#0F172A] tabular-nums">{formatSLDate(row.date)}</td>
                <td className="py-3 px-3 text-right tabular-nums text-[#64748B]">{formatLKR(row.grossBookings)}</td>
                <td className="py-3 px-3 text-right tabular-nums text-[#DC2626]">
                  {row.returnsDeducted > 0 ? `-${formatLKR(row.returnsDeducted)}` : "Rs 0.00"}
                </td>
                {basis === "delivered" && (
                  <td className="py-3 px-3 text-right tabular-nums text-[#64748B]">
                    {row.inPipeline > 0 ? `-${formatLKR(row.inPipeline)}` : "Rs 0.00"}
                  </td>
                )}
                <td className="py-3 px-3 text-right tabular-nums font-medium">{formatLKR(row.orderTotal)}</td>
                <td className="py-3 px-3 text-right tabular-nums text-[#DC2626]">{formatLKR(row.productCost)}</td>
                <td className="py-3 px-3 text-right tabular-nums text-[#DC2626]">
                  {formatLKR(row.deliveryCost + row.returnShippingLoss)}
                </td>
                <td className="py-3 px-3 text-right tabular-nums text-[#DC2626]">{formatLKR(row.expenses)}</td>
                <td
                  className={cn(
                    "py-3 px-3 text-right tabular-nums font-bold",
                    row.netProfit >= 0 ? "text-[#047857]" : "text-[#DC2626]"
                  )}
                >
                  {formatLKR(row.netProfit)}
                </td>
              </tr>
            ))}
            {dailyRows.length === 0 && (
              <tr>
                <td colSpan={basis === "delivered" ? 9 : 8} className="py-10 text-center text-[#64748B]">
                  No P&amp;L entries for the selected range yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
