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
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { ageInDays, cn, formatLKR, formatSLDate, formatSLDateTime, todaySLISO } from "@/lib/format";
import {
  getCourierTrackingUrl,
  isInDeliveryStatus,
} from "@/lib/velo-live/order-status";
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
  "Packed",
  "At Dest. Warehouse",
  "Assigned to Driver",
  "Re-Route",
  "Rescheduled",
  "Delivered",
  "Return",
  "Cancelled",
];

export default function DeliveryManagementPage() {
  const {
    orders,
    couriers,
    updateOrderStatus,
    updateOrderContactAttempts,
    addOrderComment,
    bulkReconcileOrders,
    syncLiveCouriers,
    notify,
  } = useOMS();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [courierFilter, setCourierFilter] = useState("ALL");
  const [cityFilter, setCityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [syncingCouriers, setSyncingCouriers] = useState(false);

  const [commentOrder, setCommentOrder] = useState<Order | null>(null);
  const [newComment, setNewComment] = useState("");

  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reconcileCourier, setReconcileCourier] = useState("Koombiyo");
  const [reconcileRows, setReconcileRows] = useState<ReconcileMatch[]>([]);

  const inDeliveryOrders = useMemo(() => {
    return orders.filter((o) => !o.isDraft && isInDeliveryStatus(o.status));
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

  const reRouteCount = inDeliveryOrders.filter((o) => o.status === "Re-Route").length;
  const rescheduledCount = inDeliveryOrders.filter((o) => o.status === "Rescheduled").length;
  const assignedDriverCount = inDeliveryOrders.filter((o) => o.status === "Assigned to Driver").length;
  const oldestDays = inDeliveryOrders.reduce((max, o) => Math.max(max, ageInDays(o.orderDate)), 0);

  const handleSyncCouriers = async () => {
    setSyncingCouriers(true);
    await syncLiveCouriers();
    setSyncingCouriers(false);
  };

  const handleExport = () => {
    downloadExcelSheet(
      `Velo-OMS-Delivery-Hub-${todaySLISO()}`,
      "In Delivery",
      filtered.map((o) => ({
        Order: o.orderNumber,
        Tracking: o.trackingNo,
        Courier: o.courierPartner,
        Customer: o.customerName,
        Phone: o.customerPhone,
        City: o.city,
        "Order Date": formatSLDate(o.orderDate),
        "Age (Days)": ageInDays(o.orderDate),
        "COD Amount": o.total,
        "Contact Attempts": o.contactAttempts,
        Status: o.status,
      }))
    );
    notify("Delivery Management sheet exported");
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
        const tracking = String(r.Tracking || r.tracking || r.Waybill || r["Waybill ID"] || r["Tracking No"] || "").trim();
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
      notify("Upload CSV or Excel with Waybill/Tracking, COD/Settled, and Fee columns.");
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-[#64748B]">
          Live parcels packed or in courier transit •{" "}
          <strong className="text-[#0F172A]">{inDeliveryOrders.length} orders</strong>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleSyncCouriers()}
            disabled={syncingCouriers}
          >
            <RefreshCw className={cn("w-3.5 h-3.5 text-[#2563EB]", syncingCouriers && "animate-spin")} />
            Sync Live Courier Status
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export
          </Button>
          <Button variant="primary" size="sm" onClick={() => setReconcileOpen(true)}>
            <FileSpreadsheet className="w-3.5 h-3.5" /> Reconcile courier invoice
          </Button>
        </div>
      </div>

      {/* 5 Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <div className="velo-card p-4">
          <div className="text-xs text-[#64748B]">In delivery</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{inDeliveryOrders.length}</span>
            <span className="text-xs text-[#2563EB]">• active</span>
          </div>
        </div>
        <div className="velo-card p-4">
          <div className="text-xs text-[#64748B]">Assigned to Driver</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0F172A] tabular-nums">{assignedDriverCount}</span>
            <span className="text-xs text-[#0284C7]">• out today</span>
          </div>
        </div>
        <div className="velo-card p-4">
          <div className="text-xs text-[#64748B]">Re-Route</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#EA580C] tabular-nums">{reRouteCount}</span>
            <span className="text-xs text-[#C2410C]">• needs action</span>
          </div>
        </div>
        <div className="velo-card p-4">
          <div className="text-xs text-[#64748B]">Rescheduled</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#6D28D9] tabular-nums">{rescheduledCount}</span>
            <span className="text-xs text-[#64748B]">• deferred</span>
          </div>
        </div>
        <div className="velo-card p-4 border-[#FECACA] bg-[#FEF2F2]">
          <div className="text-xs text-[#B91C1C]">Oldest</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#DC2626] tabular-nums">{oldestDays}d</span>
            <span className="text-xs text-[#B91C1C]">• max age</span>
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
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Order #, waybill, customer, phone..." />
            <Select value={courierFilter} onChange={(e) => setCourierFilter(e.target.value)}>
              <option value="ALL">All Couriers</option>
              {couriers.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Transit Stages</option>
              <option value="Packed">Packed</option>
              <option value="At Dest. Warehouse">At Dest. Warehouse</option>
              <option value="Assigned to Driver">Assigned to Driver</option>
              <option value="Re-Route">Re-Route</option>
              <option value="Rescheduled">Rescheduled</option>
            </Select>
            <Input value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} placeholder="City (e.g. Galle, Kandy)..." />
          </div>
        )}
      </div>

      {/* Delivery Action Table */}
      <div className="velo-card p-5 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1160px]">
          <thead>
            <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider">
              <th className="py-3 px-2.5">Order</th>
              <th className="py-3 px-2.5">Courier &amp; Waybill</th>
              <th className="py-3 px-2.5">Customer</th>
              <th className="py-3 px-2.5">Phone</th>
              <th className="py-3 px-2.5">Contact (1-Click)</th>
              <th className="py-3 px-2.5">Attempts</th>
              <th className="py-3 px-2.5">Live Notes</th>
              <th className="py-3 px-2.5">Order Date</th>
              <th className="py-3 px-2.5">City</th>
              <th className="py-3 px-2.5">Age</th>
              <th className="py-3 px-2.5">Live Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9] text-sm">
            {filtered.map((order) => {
              const age = ageInDays(order.orderDate);
              const trackUrl = getCourierTrackingUrl(order.courierPartner, order.trackingNo);
              return (
                <tr key={order.id} className={cn("hover:bg-[#F8FAFC]", age >= 10 && "bg-[#FEF2F2]/40")}>
                  <td className="py-3.5 px-2.5">
                    <div className="font-mono text-xs font-bold text-[#2563EB]">{order.orderNumber}</div>
                    <div className="text-[11px] text-[#64748B] tabular-nums">{formatLKR(order.total)}</div>
                  </td>
                  <td className="py-3.5 px-2.5">
                    {order.trackingNo && trackUrl ? (
                      <a
                        href={trackUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
                      >
                        {order.trackingNo} <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <div className="font-mono text-xs font-semibold text-[#0F172A]">{order.trackingNo || "—"}</div>
                    )}
                    <div className="text-[11px] text-[#64748B]">{order.courierPartner}</div>
                  </td>
                  <td className="py-3.5 px-2.5 font-medium text-[#0F172A] max-w-[160px] truncate">{order.customerName}</td>
                  <td className="py-3.5 px-2.5 text-xs text-[#475569] tabular-nums">{order.customerPhone}</td>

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
                        title="SMS"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </a>
                      <a
                        href={`https://wa.me/${order.customerPhone.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => updateOrderContactAttempts(order.id, 1)}
                        className="h-7 w-7 rounded-full bg-[#E6F7EB] text-[#1F8A43] hover:bg-[#D1F0DB] flex items-center justify-center"
                        title="WhatsApp Follow-up"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={() => {
                          updateOrderContactAttempts(order.id, 1);
                          notify(`Logged follow-up ping for ${order.orderNumber}`);
                        }}
                        className="h-7 w-7 rounded-full bg-[#E3F6FA] text-[#0D89A8] hover:bg-[#CBEFF6] flex items-center justify-center cursor-pointer"
                        title="Telegram"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          updateOrderContactAttempts(order.id, 1);
                          notify(`Queued email reminder for ${order.orderNumber}`);
                        }}
                        className="h-7 w-7 rounded-full bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] flex items-center justify-center cursor-pointer"
                        title="Email"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>

                  <td className="py-3.5 px-2.5">
                    <div className="inline-flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-full px-1.5 py-0.5">
                      <button onClick={() => updateOrderContactAttempts(order.id, -1)} className="h-5 w-5 rounded-full hover:bg-[#E2E8F0] flex items-center justify-center cursor-pointer">
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold w-4 text-center tabular-nums">{order.contactAttempts}</span>
                      <button onClick={() => updateOrderContactAttempts(order.id, 1)} className="h-5 w-5 rounded-full hover:bg-[#E2E8F0] flex items-center justify-center cursor-pointer">
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </td>

                  <td className="py-3.5 px-2.5">
                    <button
                      onClick={() => setCommentOrder(order)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-xs font-medium text-[#334155] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>{order.comments.length}</span>
                    </button>
                  </td>

                  <td className="py-3.5 px-2.5 text-xs text-[#475569] tabular-nums">{formatSLDate(order.orderDate)}</td>
                  <td className="py-3.5 px-2.5 text-xs font-medium text-[#0F172A]">{order.city}</td>
                  <td className="py-3.5 px-2.5">
                    <span
                      className={cn(
                        "inline-block px-2 py-0.5 rounded-full text-xs font-bold tabular-nums",
                        age >= 10
                          ? "bg-[#FEF2F2] text-[#DC2626]"
                          : age >= 4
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
            {filtered.length === 0 && (
              <tr>
                <td colSpan={11} className="py-12 text-center text-sm text-[#64748B]">
                  No active parcels currently in delivery.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Comments Modal */}
      <Modal
        open={Boolean(commentOrder)}
        onClose={() => setCommentOrder(null)}
        title={commentOrder ? `Live Courier & Delivery Notes — ${commentOrder.orderNumber}` : ""}
        subtitle={commentOrder ? `${commentOrder.customerName} (${commentOrder.courierPartner} ${commentOrder.trackingNo})` : ""}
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
              <Input value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Add courier follow-up note (syncs to Velo.ai)..." />
              <Button type="submit" variant="primary">Save</Button>
            </form>
          </div>
        )}
      </Modal>

      {/* Reconcile Courier COD Invoice Modal */}
      <Modal
        open={reconcileOpen}
        onClose={() => setReconcileOpen(false)}
        title="Reconcile Courier COD Invoice"
        subtitle="Upload COD settlement CSV/Excel from Koombiyo, Royal Express, IslandXpress, Domex, Citypak, or Trans Express"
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
            <label className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-dashed border-[#2563EB] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] cursor-pointer hover:bg-[#DBEAFE]">
              <Upload className="w-4 h-4" />
              Upload Settlement CSV / Excel
              <input type="file" accept=".csv,.xlsx,.xls" onChange={handleUploadCourierCSV} className="hidden" />
            </label>
          </div>

          {reconcileRows.length > 0 ? (
            <div className="overflow-x-auto border border-[#E2E8F0] rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[#64748B] uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Waybill #</th>
                    <th className="py-2.5 px-3">Matched Order</th>
                    <th className="py-2.5 px-3 text-right">Expected COD</th>
                    <th className="py-2.5 px-3 text-right">Courier Fee</th>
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
                            <CheckCircle2 className="w-3.5 h-3.5" /> {row.order.orderNumber} ({row.order.customerName})
                          </span>
                        ) : (
                          <span className="text-[#DC2626]">Unmatched waybill</span>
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
          ) : (
            <div className="p-8 text-center rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B]">
              Upload your courier COD settlement CSV/Excel file above to auto-match waybills and reconcile Delivered &amp; Paid status.
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-[#EEF2F7]">
            <div className="text-xs text-[#64748B]">
              Matched: <strong>{reconcileRows.filter((r) => r.matched).length}</strong> • Discrepancies:{" "}
              <strong className="text-[#DC2626]">{reconcileRows.filter((r) => r.discrepancy !== 0).length}</strong>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setReconcileOpen(false)}>Close</Button>
              <Button variant="primary" disabled={reconcileRows.filter((r) => r.matched).length === 0} onClick={applyReconciliation}>
                Mark Matched Delivered &amp; Paid
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
