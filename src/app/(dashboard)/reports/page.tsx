"use client";

import React, { useState } from "react";
import { Eye, Download, FileSpreadsheet, Info } from "lucide-react";
import { useOMS } from "@/lib/store";
import { formatLKR, formatSLDate, todaySLISO, toSLDateISO } from "@/lib/format";
import { Input, Modal } from "@/components/ui/primitives";
import { downloadExcelSheet } from "@/lib/excel";
import {
  resolveOrderCourierCost,
  summarizeOrderFinancials,
} from "@/lib/velo-live/order-status";

type ReportRow = Record<string, string | number>;

interface ReportDef {
  id: string;
  name: string;
  description?: string;
}

const REPORT_GROUPS: { category: string; items: ReportDef[] }[] = [
  {
    category: "SALES",
    items: [
      { id: "invoice-detail", name: "Invoice Detail Report" },
      { id: "daily-sales", name: "Daily Sales Report" },
      { id: "monthly-sales", name: "Monthly Sales Report" },
      { id: "daily-item-sales", name: "Daily Item-wise Sales Report" },
      { id: "invoice-item", name: "Invoice Item Report" },
      { id: "sales-commission", name: "Sales Report (with commission)" },
    ],
  },
  {
    category: "FINANCE",
    items: [
      { id: "expenses", name: "Expenses Report" },
      { id: "pnl", name: "Profit and Loss Report", description: "Summary, period totals, and the expense ledger" },
    ],
  },
  {
    category: "CUSTOMERS",
    items: [{ id: "customers", name: "Customers Report", description: "Includes RTO / return rate per customer" }],
  },
  {
    category: "INVENTORY",
    items: [
      { id: "stock", name: "Stock Report", description: "Current stock; ignores the dates" },
      { id: "products", name: "Product Report" },
      { id: "inventory-snapshot", name: "Inventory Snapshot", description: "Stock as at the end of the To date" },
      { id: "stock-valuation", name: "Stock Valuation", description: "Cost/retail value, aging, dead stock, and days of cover" },
    ],
  },
  {
    category: "SUPPLY CHAIN",
    items: [
      { id: "suppliers", name: "Supplier Report" },
      { id: "po", name: "PO Report (Ordered vs Received)" },
      { id: "grn", name: "GRN Report" },
    ],
  },
  {
    category: "ACCOUNTING",
    items: [
      { id: "cod", name: "COD Report" },
      { id: "returns", name: "Return Report" },
      { id: "payments", name: "Payment Received Report" },
    ],
  },
];

export default function ReportsPage() {
  const { orders, products, customers, couriers, suppliers, grns, expenses, otherIncome, customerReturns, notify } = useOMS();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [preview, setPreview] = useState<{ title: string; rows: ReportRow[] } | null>(null);

  const inRange = (dateStr: string) => {
    const d = toSLDateISO(dateStr);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const scopedOrders = orders.filter((o) => !o.isDraft && inRange(o.orderDate));
  const scopedExpenses = expenses.filter((e) => inRange(e.date));
  const scopedOtherIncome = otherIncome.filter((i) => inRange(i.date));
  const validSales = scopedOrders.filter((o) => o.status !== "Cancelled" && o.status !== "Return");
  const returnedOrdersList = scopedOrders.filter((o) => o.status === "Return");

  const buildReportRows = (id: string): ReportRow[] => {
    switch (id) {
      case "invoice-detail":
      case "daily-sales":
      case "monthly-sales":
        return validSales.map((o) => ({
          "Order #": `#${o.orderNumber}`,
          Date: formatSLDate(o.orderDate),
          Customer: o.customerName,
          Phone: o.customerPhone,
          City: o.city,
          Subtotal: o.subtotal,
          "Delivery Fee": o.deliveryFee,
          Total: o.total,
          Status: o.status,
        }));
      case "daily-item-sales":
      case "invoice-item":
        return validSales.flatMap((o) =>
          o.items.map((i) => ({
            "Order #": `#${o.orderNumber}`,
            Date: formatSLDate(o.orderDate),
            SKU: i.sku,
            Product: i.productName,
            Variant: i.variantName,
            Qty: i.quantity,
            "Unit Price": i.unitPrice,
            "Line Total": i.total,
          }))
        );
      case "sales-commission":
        return validSales.map((o) => ({
          Handler: o.handler,
          "Order #": `#${o.orderNumber}`,
          "Order Total": o.total,
          "Commission (3%)": Math.round(o.total * 0.03),
          Status: o.status,
        }));
      case "expenses":
        return scopedExpenses.map((e) => ({
          Date: formatSLDate(e.date),
          Category: e.category,
          Description: e.description,
          Account: e.bankAccountName,
          "Amount (LKR)": e.amount,
        }));
      case "pnl": {
        const fin = summarizeOrderFinancials(scopedOrders, couriers);
        const exp = scopedExpenses.reduce((s, e) => s + e.amount, 0);
        const inc = scopedOtherIncome.reduce((s, i) => s + i.amount, 0);
        const gross = fin.deliveredRevenue - fin.deliveredProductCost - fin.deliveredDeliveryCost - fin.returnShippingLoss;
        return [
          { Metric: `Gross Bookings (All ${fin.totalOrders} Orders)`, "Amount (LKR)": fin.grossBookings },
          { Metric: `Less: Returns Deducted (${fin.returnedCount})`, "Amount (LKR)": -fin.returnedRevenue },
          { Metric: `Less: Cancelled Deducted (${fin.cancelledCount})`, "Amount (LKR)": -fin.cancelledRevenue },
          { Metric: `Active Net Bookings (${fin.activeOrdersCount})`, "Amount (LKR)": fin.activeNetRevenue },
          { Metric: `Less: In-Pipeline / Not Delivered (${fin.inPipelineCount})`, "Amount (LKR)": -fin.inPipelineRevenue },
          { Metric: `Delivered Revenue (${fin.deliveredCount})`, "Amount (LKR)": fin.deliveredRevenue },
          { Metric: "Less: Product Cost (COGS)", "Amount (LKR)": -fin.deliveredProductCost },
          { Metric: "Less: Delivery Cost", "Amount (LKR)": -fin.deliveredDeliveryCost },
          { Metric: `Less: Return Shipping Loss (${fin.returnedCount})`, "Amount (LKR)": -fin.returnShippingLoss },
          { Metric: "Gross Profit", "Amount (LKR)": gross },
          { Metric: "Add: Other Income", "Amount (LKR)": inc },
          { Metric: "Less: Operating Expenses", "Amount (LKR)": -exp },
          { Metric: "Net Profit", "Amount (LKR)": gross + inc - exp },
        ];
      }
      case "customers":
        return customers.map((c) => ({
          Name: c.name,
          Phone: c.phone,
          City: c.city,
          "Total Orders": c.totalOrders,
          Delivered: c.deliveredOrders,
          Returned: c.returnedOrders,
          "RTO %": c.totalOrders > 0 ? `${Math.round((c.returnedOrders / c.totalOrders) * 100)}%` : "0%",
          "Total Spent (LKR)": c.totalSpent,
        }));
      case "stock":
      case "products":
      case "inventory-snapshot":
      case "stock-valuation":
        return products.flatMap((p) =>
          p.variants.map((v) => ({
            Product: p.name,
            Variant: v.name,
            SKU: v.sku,
            "On Hand": v.onHand,
            Committed: v.committed,
            Available: Math.max(0, v.onHand - v.committed),
            "Cost Value (LKR)": v.onHand * v.costPrice,
            "Retail Value (LKR)": v.onHand * v.sellingPrice,
          }))
        );
      case "suppliers":
        return suppliers.map((s) => ({
          Supplier: s.name,
          Contact: s.contactPerson,
          Phone: s.phone,
          City: s.city,
          Terms: s.paymentTerms,
          "Total Purchased": s.totalPurchased,
          "Unpaid Balance": s.unpaidBalance,
        }));
      case "po":
      case "grn":
        return grns.map((g) => ({
          "GRN #": g.grnNumber,
          Date: formatSLDate(g.receivedDate),
          Supplier: g.supplierName,
          Branch: g.branchName,
          "Total Cost": g.totalCost,
          Status: g.status,
        }));
      case "cod":
        return validSales
          .filter((o) => o.paymentMethod === "COD")
          .map((o) => ({
            "Order #": `#${o.orderNumber}`,
            Courier: o.courierPartner,
            Tracking: o.trackingNo,
            Customer: o.customerName,
            "COD Amount": o.total,
            "Payment Status": o.paymentStatus,
            "Delivery Status": o.status,
          }));
      case "returns":
        return [
          ...returnedOrdersList.map((o) => ({
            "Return / Order #": o.orderNumber,
            Customer: o.customerName,
            Phone: o.customerPhone,
            Product: o.items.map((i) => `${i.productName} x${i.quantity}`).join(", "),
            "Deducted Total": o.total,
            "Courier Loss": resolveOrderCourierCost(o, couriers).returnCharge,
            Courier: o.courierPartner,
            Reason: o.notes || "Courier RTO / Returned",
          })),
          ...customerReturns.map((r) => ({
            "Return / Order #": `${r.returnNumber} (${r.orderNumber})`,
            Customer: r.customerName,
            Phone: r.customerPhone,
            Product: `${r.productName} x${r.quantity}`,
            "Deducted Total": 0,
            "Courier Loss": 0,
            Courier: "Manual Return",
            Reason: r.reason,
          })),
        ];
      default:
        return validSales
          .filter((o) => o.paidAmount > 0)
          .map((o) => ({
            "Order #": `#${o.orderNumber}`,
            Customer: o.customerName,
            Method: o.paymentMethod,
            "Paid Amount": o.paidAmount,
            Date: formatSLDate(o.orderDate),
          }));
    }
  };

  const handleDownload = (item: ReportDef) => {
    const rows = buildReportRows(item.id);
    downloadExcelSheet(`Velo-OMS-${item.id}-${todaySLISO()}`, item.name, rows);
    notify(`Downloaded ${item.name} (.xlsx)`);
  };

  return (
    <div className="space-y-5">
      {/* Date Filter Bar */}
      <div className="velo-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="text-xs text-[#64748B] flex items-center gap-2">
            From
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-38 py-1.5 text-xs" />
          </label>
          <label className="text-xs text-[#64748B] flex items-center gap-2">
            To
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-38 py-1.5 text-xs" />
          </label>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#64748B] bg-[#F8FAFC] px-3.5 py-2 rounded-full border border-[#E2E8F0]">
          <Info className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          Sri Lanka time. Cancelled and returned orders are excluded from sales.
        </div>
      </div>

      {/* Categorized Report Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {REPORT_GROUPS.map((group) => (
          <div key={group.category} className="velo-card p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#EEF2F7]">
              <span className="text-xs font-bold tracking-wider text-[#2563EB] uppercase">{group.category}</span>
              <span className="text-[11px] text-[#94A3B8]">{group.items.length} reports</span>
            </div>

            <div className="divide-y divide-[#F1F5F9]">
              {group.items.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <FileSpreadsheet className="w-4 h-4 text-[#10B981] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#0F172A] truncate">{item.name}</div>
                      {item.description && <div className="text-xs text-[#64748B]">{item.description}</div>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => setPreview({ title: item.name, rows: buildReportRows(item.id) })}
                      className="p-2 rounded-full bg-[#F8FAFC] hover:bg-[#EEF2F7] text-[#475569] cursor-pointer"
                      title="Preview Report"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDownload(item)}
                      className="p-2 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] cursor-pointer"
                      title="Download .xlsx"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Preview Modal */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.title || ""}
        subtitle={`Preview (${preview?.rows.length || 0} rows) • ${fromDate || toDate ? `${fromDate ? formatSLDate(fromDate) : "Start"} to ${toDate ? formatSLDate(toDate) : "Today"}` : "All Time (SLST)"}`}
        maxWidth="max-w-4xl"
      >
        {preview && preview.rows.length > 0 ? (
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#64748B] uppercase">
                <tr>
                  {Object.keys(preview.rows[0]).map((k) => (
                    <th key={k} className="py-2.5 px-3 whitespace-nowrap">{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {preview.rows.map((r, i) => (
                  <tr key={i}>
                    {Object.entries(r).map(([k, v]) => (
                      <td key={k} className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                        {typeof v === "number" && /LKR|Total|Fee|Cost|Amount|Price|Balance|Purchased|Profit|Commission/i.test(k)
                          ? formatLKR(v)
                          : String(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-8 text-sm text-[#64748B]">No records in selected range.</div>
        )}
      </Modal>
    </div>
  );
}
