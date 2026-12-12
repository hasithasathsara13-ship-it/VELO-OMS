"use client";

import React, { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import {
  Download,
  FileSpreadsheet,
  Phone,
  MessageSquare,
  MessageCircle,
  Send,
  Mail,
  Minus,
  Plus,
  Filter,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  Upload,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { ageInDays, cn, formatLKR, formatSLDate, formatSLDateTime, todaySLISO } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";
import { downloadExcelSheet } from "@/lib/excel";
import type { Order, OrderStatus } from "@/types/oms";

interface ReconcileMatch {
  trackingNo: string;
  order?: Order;
  settledCod: number;
  courierFee: number;
  expectedCod: number;
  discrepancy: number;
  matched: boolean;
}

const DELIVERY_STATUSES: OrderStatus[] = [
  "Shipped",
  "Out for Delivery",
  "Delivered",
  "Follow-up Needed",
  "Return Marked",
  "Return Received",
];

export default function DeliveryManagementPage() {
  const {
    orders,
    couriers,
    updateOrderStatus,
    updateOrderContactAttempts,
    addOrderComment,
    bulkReconcileOrders,
    notify,
  } = useOMS();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [courierFilter, setCourierFilter] = useState("ALL");
  const [cityFilter, setCityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [commentOrder, setCommentOrder] = useState<Order | null>(null);
  const [newComment, setNewComment] = useState("");

  // Courier Invoice Reconciliation Modal State
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reconcileCourier, setReconcileCourier] = useState("Domex");
  const [reconcileRows, setReconcileRows] = useState<ReconcileMatch[]>([]);

  const inDeliveryOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        !o.isDraft &&
        ["Shipped", "Out for Delivery", "Follow-up Needed", "Return Marked"].includes(o.status)
    );
  }, [orders]);

  const filtered = useMemo(() => {
    return inDeliveryOrders.filter((o) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !o.orderNumber.toLowerCase().includes(q) &&
          !o.trackingNo.toLowerCase().includes(q) &&
          !o.customerName.toLowerCase().includes(q) &&
          !o.customerPhone.includes(q)
        ) {
          return false;
        }
      }
      if (courierFilter !== "ALL" && o.courierPartner !== courierFilter) return false;
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (cityFilter.trim() && !o.city.toLowerCase().includes(cityFilter.toLowerCase())) return false;
      return true;
    });
  }, [inDeliveryOrders, search, courierFilter, statusFilter, cityFilter]);

  const followUpCount = inDeliveryOrders.filter((o) => o.status === "Follow-up Needed").length;
  const withAttemptsCount = inDeliveryOrders.filter((o) => o.contactAttempts > 0).length;
  const exchangeCount = inDeliveryOrders.filter((o) => o.isExchange).length;
  const oldestDays = inDeliveryOrders.reduce((max, o) => Math.max(max, ageInDays(o.orderDate)), 0);

  const handleExport = () => {
    downloadExcelSheet(
      `Velo-OMS-Delivery-Hub-${todaySLISO()}`,
      "In Delivery",
      filtered.map((o) => ({
        Order: `#${o.orderNumber}`,
        Tracking: o.trackingNo,
        Courier: o.courierPartner,
        Customer: o.customerName,
        Phone: o.customerPhone,
        City: o.city,
        "Order Date": formatSLDate(o.orderDate),
        "Age (Days)": ageInDays(o.orderDate),
        "COD Amount": o.total,
        "Contact Attempts": o.contactAttempts,
        "Sales Person": o.handler,
        Status: o.status,
      }))
    );
    notify("Delivery Management sheet exported");
  };

  const runSampleReconciliation = () => {
    const sample = inDeliveryOrders.map((o, idx) => {
      const fee = Math.round(o.deliveryFee + o.total * 0.015);
      const discrepancy = idx === 1 ? -150 : 0;
      const settled = o.total - fee + discrepancy;
      return {
        trackingNo: o.trackingNo || `TRK-${o.orderNumber}`,
        order: o,
        expectedCod: o.total,
        courierFee: fee,
        settledCod: settled,
        discrepancy,
        matched: true,
      };
    });
    setReconcileRows(sample);
  };

  const handleUploadCourierCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const parsed: ReconcileMatch[] = rows.map((r) => {
        const tracking = String(r.Tracking || r.tracking || r.Waybill || r["Tracking No"] || "").trim();
        const settled = Number(r.Settled || r.COD || r.Amount || 0);
        const fee = Number(r.Fee || r["Delivery Fee"] || 350);
        const order = orders.find((o) => o.trackingNo.toLowerCase() === tracking.toLowerCase());
        const expected = order ? order.total : 0;
        const discrepancy = order ? settled + fee - expected : 0;
        return {
          trackingNo: tracking || "UNKNOWN",
          order,
          expectedCod: expected,
          courierFee: fee,
          settledCod: settled,
          discrepancy,
          matched: Boolean(order),
        };
      });
      setReconcileRows(parsed);
      notify(`Parsed ${parsed.length} rows from ${file.name}`);
    } catch {
      notify("Could not parse file. Use CSV or Excel with Tracking, COD, and Fee columns.");
    }
  };

  const applyReconciliation = () => {
    const matchedIds = reconcileRows.filter((r) => r.matched && r.order).map((r) => r.order!.id);
    if (matchedIds.length === 0) return;
    bulkReconcileOrders(matchedIds);
    setReconcileOpen(false);
    setReconcileRows([]);
  };

  return (
    <div className="space-y-5">
      {/* Header Subtitle + Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-[#64748B]">
          Orders that have shipped and are not yet received •{" "}
          <strong className="text-[#0F172A]">{inDeliveryOrders.length} orders</strong>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setReconcileOpen(true);
              if (reconcileRows.length === 0) runSampleReconciliation();
            }}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#60A5FA]" /> Reconcile courier invoice
          </Button>
        </div>
      </div>

      {/* 5 Summary Metric Cards (matching screenshot's 5-card top strip!) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <div className="velo-card p-4">
          <div className="text-xs text-[#64748B]">In delivery</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{inDeliveryOrders.length}</span>
            <span className="text-xs text-[#2563EB]">• active parcels</span>
          </div>
        </div>
        <div className="velo-card p-4">
          <div className="text-xs text-[#64748B]">Follow-up</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{followUpCount}</span>
            <span className="text-xs text-[#B45309]">• needs call</span>
          </div>
        </div>
        <div className="velo-card p-4">
          <div className="text-xs text-[#64748B]">With attempts</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{withAttemptsCount}</span>
            <span className="text-xs text-[#64748B]">• contacted</span>
          </div>
        </div>
        <div className="velo-card p-4">
          <div className="text-xs text-[#64748B]">Exchange</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{exchangeCount}</span>
            <span className="text-xs text-[#64748B]">• return swap</span>
          </div>
        </div>
        <div className="velo-card p-4 border-[#FECACA] bg-[#FEF2F2]">
          <div className="text-xs text-[#B91C1C]">Oldest</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#DC2626] tabular-nums">{oldestDays}d</span>
            <span className="text-xs text-[#B91C1C]">• escalate now</span>
          </div>
        </div>
      </div>

      {/* Collapsible Filters Bar */}
      <div className="velo-card p-4">
        <button
          onClick={() => setFiltersOpen((o) => !o)}
          className="w-full flex items-center justify-between text-xs font-semibold text-[#0F172A] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-[#2563EB]" />
            Filters ({filtered.length} shown)
          </span>
          {filtersOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {filtersOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-3 pt-3 border-t border-[#EEF2F7]">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Order #, tracking, customer, phone..." />
            <Select value={courierFilter} onChange={(e) => setCourierFilter(e.target.value)}>
              <option value="ALL">All Couriers</option>
              {couriers.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Delivery Statuses</option>
              <option value="Shipped">Shipped</option>
              <option value="Out for Delivery">Out for Delivery</option>
              <option value="Follow-up Needed">Follow-up Needed</option>
              <option value="Return Marked">Return Marked</option>
            </Select>
            <Input value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} placeholder="City (e.g. Galle, Jaffna)..." />
          </div>
        )}
      </div>

      {/* Delivery Action Table */}
      <div className="velo-card p-5 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1160px]">
          <thead>
            <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider">
              <th className="py-3 px-2.5">Order</th>
              <th className="py-3 px-2.5">Tracking</th>
              <th className="py-3 px-2.5">Customer</th>
              <th className="py-3 px-2.5">Phone</th>
              <th className="py-3 px-2.5">Contact (1-Click)</th>
              <th className="py-3 px-2.5">Contact Attempts</th>
              <th className="py-3 px-2.5">Comments</th>
              <th className="py-3 px-2.5">Sales Person</th>
              <th className="py-3 px-2.5">Order Date</th>
              <th className="py-3 px-2.5">City</th>
              <th className="py-3 px-2.5">Age</th>
              <th className="py-3 px-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9] text-sm">
            {filtered.map((order) => {
              const age = ageInDays(order.orderDate);
              return (
                <tr key={order.id} className={cn("hover:bg-[#F8FAFC]", age >= 14 && "bg-[#F8FAFC]")}>
                  <td className="py-3.5 px-2.5">
                    <a
                      href={`/orders?status=${encodeURIComponent(order.status)}`}
                      className="font-semibold text-[#225EA8] hover:underline"
                    >
                      #{order.orderNumber}
                    </a>
                    <div className="text-[11px] text-[#64748B] tabular-nums">{formatLKR(order.total)}</div>
                  </td>
                  <td className="py-3.5 px-2.5">
                    <div className="font-mono text-xs font-semibold text-[#0F172A]">{order.trackingNo || "—"}</div>
                    <div className="text-[11px] text-[#64748B]">{order.courierPartner}</div>
                  </td>
                  <td className="py-3.5 px-2.5 font-medium text-[#0F172A]">{order.customerName}</td>
                  <td className="py-3.5 px-2.5 text-xs text-[#475569] tabular-nums">{order.customerPhone}</td>

                  {/* 5 Color-Coded 1-Click Action Buttons */}
                  <td className="py-3.5 px-2.5">
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`tel:${order.customerPhone}`}
                        onClick={() => updateOrderContactAttempts(order.id, 1)}
                        className="h-7 w-7 rounded-full bg-[#E8F1FD] text-[#1D63C9] hover:bg-[#D4E6FC] flex items-center justify-center"
                        title="Phone Call"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                      <a
                        href={`sms:${order.customerPhone}`}
                        onClick={() => updateOrderContactAttempts(order.id, 1)}
                        className="h-7 w-7 rounded-full bg-[#F3EAFC] text-[#7A35B8] hover:bg-[#E7D6FA] flex items-center justify-center"
                        title="Send SMS"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={() => {
                          updateOrderContactAttempts(order.id, 1);
                          notify(`Sent Velo.ai WhatsApp COD follow-up to ${order.customerName} (${order.customerPhone})`);
                        }}
                        className="h-7 w-7 rounded-full bg-[#E6F7EB] text-[#1F8A43] hover:bg-[#D1F0DB] flex items-center justify-center cursor-pointer"
                        title="WhatsApp via Velo.ai"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          updateOrderContactAttempts(order.id, 1);
                          notify(`Opened Telegram chat for ${order.customerPhone}`);
                        }}
                        className="h-7 w-7 rounded-full bg-[#E3F6FA] text-[#0D89A8] hover:bg-[#CBEFF6] flex items-center justify-center cursor-pointer"
                        title="Telegram"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          updateOrderContactAttempts(order.id, 1);
                          notify(`Sent delivery reminder email for #${order.orderNumber}`);
                        }}
                        className="h-7 w-7 rounded-full bg-[#EFF6FF] text-[#D16020] hover:bg-[#DBEAFE] flex items-center justify-center cursor-pointer"
                        title="Email"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>

                  {/* Interactive Contact Attempts Stepper (- 0 +) + Progress Bars */}
                  <td className="py-3.5 px-2.5">
                    <div className="inline-flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-full px-1.5 py-0.5">
                      <button
                        onClick={() => updateOrderContactAttempts(order.id, -1)}
                        className="h-5 w-5 rounded-full hover:bg-[#E2E8F0] flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold w-4 text-center tabular-nums">{order.contactAttempts}</span>
                      <button
                        onClick={() => updateOrderContactAttempts(order.id, 1)}
                        className="h-5 w-5 rounded-full hover:bg-[#E2E8F0] flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex gap-1 mt-1.5 w-20">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={cn(
                            "h-1 flex-1 rounded-full",
                            order.contactAttempts >= step
                              ? step >= 3
                                ? "bg-[#DC2626]"
                                : "bg-[#2563EB]"
                              : "bg-[#E2E8F0]"
                          )}
                        />
                      ))}
                    </div>
                  </td>

                  {/* Comments Bubble */}
                  <td className="py-3.5 px-2.5">
                    <button
                      onClick={() => setCommentOrder(order)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-xs font-medium text-[#334155] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>{order.comments.length}</span>
                    </button>
                  </td>

                  <td className="py-3.5 px-2.5 text-xs text-[#475569]">{order.handler}</td>
                  <td className="py-3.5 px-2.5 text-xs text-[#475569] tabular-nums">{formatSLDate(order.orderDate)}</td>
                  <td className="py-3.5 px-2.5 text-xs font-medium text-[#0F172A]">{order.city}</td>
                  <td className="py-3.5 px-2.5">
                    <span
                      className={cn(
                        "inline-block px-2 py-0.5 rounded-full text-xs font-bold tabular-nums",
                        age >= 14
                          ? "bg-[#FEF2F2] text-[#DC2626]"
                          : age >= 5
                            ? "bg-[#FFFBEB] text-[#B45309]"
                            : "bg-[#F1F5F9] text-[#475569]"
                      )}
                    >
                      {age}d
                    </span>
                  </td>
                  <td className="py-3.5 px-2.5">
                    <select
                      value={order.status}
                      onChange={(e) => updateOrderStatus(order.id, e.target.value as OrderStatus)}
                      className="text-xs font-medium rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 cursor-pointer focus:outline-none focus:border-[#2563EB]"
                    >
                      {DELIVERY_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Timestamped Delivery Comments Modal */}
      <Modal
        open={Boolean(commentOrder)}
        onClose={() => setCommentOrder(null)}
        title={commentOrder ? `Delivery Notes — #${commentOrder.orderNumber}` : ""}
        subtitle={commentOrder ? `${commentOrder.customerName} (${commentOrder.courierPartner} #${commentOrder.trackingNo})` : ""}
      >
        {commentOrder && (
          <div className="space-y-4">
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {(orders.find((o) => o.id === commentOrder.id)?.comments || []).map((c) => (
                <div key={c.id} className="p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="flex justify-between text-[11px] text-[#64748B]">
                    <span className="font-semibold text-[#0F172A]">{c.author}</span>
                    <span>{formatSLDateTime(c.createdAt)}</span>
                  </div>
                  <p className="text-xs text-[#334155] mt-1">{c.text}</p>
                </div>
              ))}
              {(orders.find((o) => o.id === commentOrder.id)?.comments.length ?? 0) === 0 && (
                <div className="text-xs text-[#64748B] text-center py-6">No delivery notes yet.</div>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addOrderComment(commentOrder.id, newComment);
                setNewComment("");
              }}
              className="flex gap-2"
            >
              <Input
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Add courier call note or customer reschedule time..."
              />
              <Button type="submit" variant="primary">Add</Button>
            </form>
          </div>
        )}
      </Modal>

      {/* Reconcile Courier Invoice Modal (Domex, Koombiyo, PromptXP, Grasshoppers, Certis, Trans Express) */}
      <Modal
        open={reconcileOpen}
        onClose={() => setReconcileOpen(false)}
        title="Reconcile Courier COD Invoice"
        subtitle="Upload COD settlement CSV/Excel from Domex, Koombiyo, PromptXP, Grasshoppers, Certis, or Trans Express"
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="text-xs font-medium text-[#475569]">
              Courier Partner
              <Select value={reconcileCourier} onChange={(e) => setReconcileCourier(e.target.value)} className="mt-1">
                {couriers.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </Select>
            </label>
            <label className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-dashed border-[#2563EB] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] cursor-pointer hover:bg-[#EFF6FF]">
              <Upload className="w-4 h-4" />
              Upload Settlement CSV / Excel
              <input type="file" accept=".csv,.xlsx,.xls" onChange={handleUploadCourierCSV} className="hidden" />
            </label>
          </div>

          <div className="overflow-x-auto border border-[#E2E8F0] rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#64748B] uppercase">
                <tr>
                  <th className="py-2.5 px-3">Tracking #</th>
                  <th className="py-2.5 px-3">Matched Order</th>
                  <th className="py-2.5 px-3 text-right">Expected COD</th>
                  <th className="py-2.5 px-3 text-right">Courier & COD Fee</th>
                  <th className="py-2.5 px-3 text-right">Net Settled</th>
                  <th className="py-2.5 px-3 text-right">Discrepancy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {reconcileRows.map((row, i) => (
                  <tr key={i} className={row.discrepancy !== 0 ? "bg-[#FEF2F2]/60" : ""}>
                    <td className="py-2.5 px-3 font-mono font-semibold">{row.trackingNo}</td>
                    <td className="py-2.5 px-3">
                      {row.order ? (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> #{row.order.orderNumber} ({row.order.customerName})
                        </span>
                      ) : (
                        <span className="text-[#DC2626]">Unmatched tracking</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatLKR(row.expectedCod)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#DC2626]">-{formatLKR(row.courierFee)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{formatLKR(row.settledCod)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {row.discrepancy === 0 ? (
                        <span className="text-[#047857] font-semibold">OK</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#DC2626] font-bold">
                          <AlertTriangle className="w-3 h-3" /> {formatLKR(row.discrepancy)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#EEF2F7]">
            <div className="text-xs text-[#64748B]">
              Matched: <strong>{reconcileRows.filter((r) => r.matched).length}</strong> • Discrepancies:{" "}
              <strong className="text-[#DC2626]">{reconcileRows.filter((r) => r.discrepancy !== 0).length}</strong>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setReconcileOpen(false)}>Close</Button>
              <Button variant="primary" onClick={applyReconciliation}>
                Bulk Mark Matched as Delivered & Paid
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
