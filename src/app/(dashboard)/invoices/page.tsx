"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Search, FileText, Receipt, Tag, ClipboardList, ExternalLink, Loader2 } from "lucide-react";
import { useOMS } from "@/lib/store";
import { formatLKR, formatSLDate } from "@/lib/format";
import { Input, Select, StatusPill } from "@/components/ui/primitives";
import { openOrderPDF, type OMSDocType } from "@/lib/pdf-documents";
import type { Order } from "@/types/oms";

export default function InvoicesPage() {
  const { orders, organization, notify } = useOMS();
  const [search, setSearch] = useState("");
  const [orderNum, setOrderNum] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [generatingKey, setGeneratingKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (o.isDraft) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !o.customerName.toLowerCase().includes(q) &&
          !o.customerPhone.includes(q) &&
          !o.trackingNo.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (orderNum.trim() && !o.orderNumber.includes(orderNum.replace("#", ""))) return false;
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (deliveryDate && o.deliveryDate !== deliveryDate) return false;
      return true;
    });
  }, [orders, search, orderNum, statusFilter, deliveryDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleOpenPDF = async (order: Order, type: OMSDocType) => {
    const key = `${order.id}-${type}`;
    setGeneratingKey(key);
    try {
      await openOrderPDF(order, organization, type);
      notify(`Opened ${type.replace("-", " ")} PDF for #${order.orderNumber}`);
    } finally {
      setGeneratingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="velo-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Customer / Tracking No."
              className="pl-10"
            />
          </div>
          <div className="md:col-span-3">
            <Input
              value={orderNum}
              onChange={(e) => {
                setOrderNum(e.target.value);
                setPage(1);
              }}
              placeholder="Order Number..."
            />
          </div>
          <div className="md:col-span-3">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Order Statuses</option>
              <option value="New">New</option>
              <option value="In Progress">In Progress</option>
              <option value="Shipped">Shipped</option>
              <option value="Delivered">Delivered</option>
              <option value="Return Marked">Return Marked</option>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
          </div>
        </div>

        {/* Invoices Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider">
                <th className="py-3 px-3">Order #</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Total & Status</th>
                <th className="py-3 px-3 text-right">Printable PDF Documents</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {paginated.map((order) => (
                <tr key={order.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3.5 px-3 font-semibold text-[#0F172A]">#{order.orderNumber}</td>
                  <td className="py-3.5 px-3">
                    <div className="font-medium text-[#0F172A]">{order.customerName}</div>
                    <div className="text-xs text-[#64748B] tabular-nums">{order.customerPhone} • {order.city}</div>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-[#475569] tabular-nums">{formatSLDate(order.orderDate)}</td>
                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold tabular-nums">{formatLKR(order.total)}</span>
                      <StatusPill status={order.status} />
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                      <Link
                        href="/orders"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[#F8FAFC] hover:bg-[#EEF2F7] text-[#334155] border border-[#E2E8F0]"
                      >
                        <ExternalLink className="w-3 h-3" /> View order
                      </Link>
                      {(
                        [
                          { type: "invoice", label: "View invoice", icon: FileText },
                          { type: "sales-order", label: "View sales order", icon: ClipboardList },
                          { type: "receipt", label: "View receipt", icon: Receipt },
                          { type: "waybill", label: "View slip (4×6)", icon: Tag },
                        ] as const
                      ).map((doc) => {
                        const Icon = doc.icon;
                        const busy = generatingKey === `${order.id}-${doc.type}`;
                        return (
                          <button
                            key={doc.type}
                            onClick={() => void handleOpenPDF(order, doc.type)}
                            disabled={busy}
                            className={
                              doc.type === "waybill"
                                ? "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#0F172A] hover:bg-[#1E293B] text-white cursor-pointer"
                                : "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] cursor-pointer"
                            }
                          >
                            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Icon className="w-3 h-3" />}
                            {doc.label}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#EEF2F7] text-xs text-[#64748B]">
          <div>
            Showing <strong>{filtered.length === 0 ? 0 : (page - 1) * pageSize + 1}</strong> to{" "}
            <strong>{Math.min(page * pageSize, filtered.length)}</strong> of{" "}
            <strong>{filtered.length}</strong> results
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5">
              Show
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              per page
            </label>
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={
                    p === page
                      ? "h-7 w-7 rounded-full bg-[#0F172A] text-white font-semibold"
                      : "h-7 w-7 rounded-full hover:bg-[#EEF2F7] cursor-pointer"
                  }
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
