"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  Printer,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDate, formatSLDateTime } from "@/lib/format";
import { downloadOrderPDF, openOrderPDF, type OMSDocType } from "@/lib/pdf-documents";

const DOC_TABS: { id: OMSDocType; label: string; heading: string; prefix: string }[] = [
  { id: "invoice", label: "Invoice", heading: "Invoice", prefix: "INV" },
  { id: "sales-order", label: "Sales order", heading: "Sales Order", prefix: "SO" },
  { id: "receipt", label: "Receipt", heading: "Payment Receipt", prefix: "RCP" },
  { id: "waybill", label: "Slip", heading: "Courier Waybill Slip (4×6)", prefix: "SLP" },
];

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "VO";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function InvoiceViewerContent() {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const { orders, organization, notify } = useOMS();

  const initialType = (searchParams.get("type") as OMSDocType) || "invoice";
  const validInitial: OMSDocType = DOC_TABS.some((t) => t.id === initialType)
    ? initialType
    : "invoice";

  const [docType, setDocType] = useState<OMSDocType>(validInitial);
  const [downloading, setDownloading] = useState(false);

  const order = useMemo(() => {
    const raw = decodeURIComponent(params.orderId || "");
    return (
      orders.find((o) => o.id === raw || o.orderNumber === raw) ||
      orders.find((o) => !o.isDraft) ||
      orders[0]
    );
  }, [orders, params.orderId]);

  if (!order) {
    return (
      <div className="velo-card p-10 text-center space-y-3">
        <p className="text-sm text-[#64748B]">Order not found.</p>
        <Link href="/invoices" className="text-xs font-semibold text-[#2563EB] hover:underline">
          ← Back to invoices
        </Link>
      </div>
    );
  }

  const activeTab = DOC_TABS.find((t) => t.id === docType) || DOC_TABS[0];
  const balanceDue = Math.max(0, order.total - order.paidAmount);
  const codDue = order.paymentStatus === "Paid" ? 0 : balanceDue;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadOrderPDF(order, organization, docType);
      notify(`Downloaded ${activeTab.heading} PDF for #${order.orderNumber}`);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = async () => {
    await openOrderPDF(order, organization, docType);
  };

  return (
    <div className="space-y-4">
      {/* Top Action Header matching the reference layout */}
      <div className="velo-card p-5 pb-0 overflow-hidden print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4">
          <div>
            <Link
              href="/invoices"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] mb-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to invoices
            </Link>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A]">
              {activeTab.heading} — Order #{order.orderNumber}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/orders?status=ALL`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] text-xs font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View order
            </Link>
            <button
              type="button"
              onClick={() => void handlePrint()}
              title="Open Printable PDF"
              className="p-2.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={downloading}
              title="Download PDF"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span className="hidden sm:inline">Download PDF</span>
            </button>
          </div>
        </div>

        {/* 4 Document Switch Tabs (Invoice | Sales order | Receipt | Slip) */}
        <div className="flex items-center gap-1 border-t border-[#EEF2F7] -mx-5 px-5 pt-1">
          {DOC_TABS.map((t) => {
            const active = docType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setDocType(t.id)}
                className={cn(
                  "px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer",
                  active
                    ? "border-[#2563EB] text-[#2563EB]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Document Paper Preview Stage */}
      <div className="rounded-[22px] bg-[#E8EEF6] border border-[#D8E2EE] p-4 sm:p-8 flex justify-center overflow-x-auto print:bg-white print:border-0 print:p-0">
        {docType === "waybill" ? (
          /* 4x6 Thermal Courier Waybill Preview */
          <div className="w-full max-w-[400px] bg-white rounded-2xl border-2 border-[#0F172A] shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#CBD5E1] pb-3">
              <div className="flex items-center gap-2.5">
                {organization.logoUrl ? (
                  <img
                    src={organization.logoUrl}
                    alt={organization.name}
                    className="h-9 w-9 object-contain rounded-lg border border-[#E2E8F0] p-0.5 bg-white"
                  />
                ) : (
                  <div className="h-9 w-9 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] font-bold text-xs flex items-center justify-center">
                    {getInitials(organization.name)}
                  </div>
                )}
                <div>
                  <div className="text-sm font-bold text-[#0F172A]">{organization.name}</div>
                  <div className="text-[11px] text-[#64748B]">{organization.phone}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold uppercase text-[#0F172A]">
                  {order.courierPartner || "COURIER"}
                </div>
                <div className="text-[11px] text-[#64748B]">ORDER #{order.orderNumber}</div>
              </div>
            </div>

            <div className="border border-[#0F172A] rounded-xl py-3 px-3 text-center">
              <div className="font-mono text-xl font-bold tracking-[0.25em] text-[#0F172A] select-none">
                |||| || |||| | ||| |||| ||
              </div>
              <div className="text-xs font-bold tracking-wider text-[#0F172A] mt-1">
                TRACKING: {order.trackingNo || `VL-${order.orderNumber}`}
              </div>
            </div>

            <div className="bg-[#0F172A] text-white rounded-xl py-3.5 px-4 text-center">
              <div className="text-[10px] tracking-widest uppercase text-[#93C5FD]">
                {codDue > 0 ? "Cash on Delivery (COD)" : "Prepaid — Do Not Collect Cash"}
              </div>
              <div className="text-2xl font-bold tabular-nums mt-0.5">{formatLKR(codDue)}</div>
            </div>

            <div className="border-b border-[#E2E8F0] pb-3 space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Deliver To (Recipient)
              </div>
              <div className="text-base font-bold text-[#0F172A]">{order.customerName}</div>
              <div className="text-sm font-semibold text-[#0F172A] tabular-nums">
                {order.customerPhone}
              </div>
              <div className="text-xs text-[#334155]">{order.deliveryAddress}</div>
              <div className="text-xs font-bold uppercase text-[#2563EB] pt-0.5">
                {order.city} / {order.district}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Contents ({order.items.reduce((s, i) => s + i.quantity, 0)} Items)
              </div>
              {order.items.map((item) => (
                <div key={item.id} className="text-xs text-[#0F172A]">
                  • <strong>{item.quantity}×</strong> {item.productName} ({item.variantName})
                </div>
              ))}
            </div>

            <div className="border-t border-[#E2E8F0] pt-3 flex items-center justify-between text-[10px] text-[#64748B]">
              <div>
                <div className="uppercase font-semibold">If undelivered return to:</div>
                <div>
                  {organization.name}, {organization.address}
                </div>
              </div>
              <div className="text-right">
                <div className="uppercase font-semibold">Date</div>
                <div className="font-bold text-[#0F172A]">{formatSLDate(order.orderDate)}</div>
              </div>
            </div>
          </div>
        ) : (
          /* Crisp A4 Invoice / Sales Order / Receipt Preview matching our beautiful design + dedicated Logo Space */
          <div className="w-full max-w-[820px] bg-white rounded-2xl border border-[#E2E8F0] shadow-xl p-8 sm:p-11 space-y-7">
            {/* Top Brand + Logo Slot & Document Meta */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pb-6 border-b border-[#E2E8F0]">
              <div className="space-y-2.5 max-w-md">
                {/* Dedicated Store Logo Slot */}
                <div className="flex items-center gap-3">
                  {organization.logoUrl ? (
                    <img
                      src={organization.logoUrl}
                      alt={organization.name}
                      className="h-14 max-w-[160px] object-contain rounded-xl border border-[#E2E8F0] bg-white p-1.5"
                    />
                  ) : (
                    <Link
                      href="/settings?tab=company"
                      className="group flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border border-dashed border-[#93C5FD] bg-[#EFF6FF]/60 hover:bg-[#EFF6FF] transition-colors print:border-solid"
                    >
                      <div className="h-9 w-9 rounded-xl bg-[#2563EB] text-white font-bold text-sm flex items-center justify-center">
                        {getInitials(organization.name)}
                      </div>
                      <div className="text-left print:hidden">
                        <div className="text-xs font-semibold text-[#1D4ED8] flex items-center gap-1">
                          <ImagePlus className="w-3.5 h-3.5" /> Add Store Logo
                        </div>
                        <div className="text-[10px] text-[#64748B]">Upload in Settings → Company</div>
                      </div>
                    </Link>
                  )}
                  {organization.logoUrl && (
                    <Link
                      href="/settings?tab=company"
                      className="text-[11px] font-medium text-[#2563EB] hover:underline print:hidden"
                    >
                      Change logo
                    </Link>
                  )}
                </div>

                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    {organization.name}
                  </h1>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {organization.address}, {organization.city}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    BR: {organization.brNumber} • Tel: {organization.phone} • {organization.email}
                  </p>
                </div>
              </div>

              <div className="sm:text-right flex flex-col sm:items-end gap-3 w-full sm:w-auto">
                <div className="text-2xl font-bold tracking-widest uppercase text-[#2563EB]">
                  {activeTab.heading}
                </div>

                {/* Crisp Meta Box (Invoice No / Date / Sales Rep) */}
                <div className="grid grid-cols-3 border border-[#CBD5E1] rounded-xl overflow-hidden text-center w-full sm:w-auto">
                  <div className="border-r border-[#CBD5E1]">
                    <div className="bg-[#EFF6FF] px-3 py-1.5 text-[10px] font-bold uppercase text-[#1E40AF]">
                      {activeTab.prefix} NO
                    </div>
                    <div className="px-3 py-2 text-xs font-bold text-[#0F172A] tabular-nums">
                      {activeTab.prefix}-{order.orderNumber}
                    </div>
                  </div>
                  <div className="border-r border-[#CBD5E1]">
                    <div className="bg-[#EFF6FF] px-3 py-1.5 text-[10px] font-bold uppercase text-[#1E40AF]">
                      DATE
                    </div>
                    <div className="px-3 py-2 text-xs font-semibold text-[#0F172A] tabular-nums">
                      {formatSLDate(order.orderDate)}
                    </div>
                  </div>
                  <div>
                    <div className="bg-[#EFF6FF] px-3 py-1.5 text-[10px] font-bold uppercase text-[#1E40AF]">
                      SALES REP
                    </div>
                    <div className="px-3 py-2 text-xs font-semibold text-[#0F172A]">
                      {order.handler || "Team"}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-[#64748B]">
                  Delivery Date: <strong className="text-[#0F172A]">{formatSLDate(order.deliveryDate)}</strong>
                </div>
              </div>
            </div>

            {/* Bill To & Fulfillment Info Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#2563EB] mb-1.5">
                  Bill / Ship To
                </div>
                <div className="text-sm font-bold text-[#0F172A]">{order.customerName}</div>
                <div className="text-xs text-[#334155] tabular-nums">{order.customerPhone}</div>
                <div className="text-xs text-[#64748B]">{order.deliveryAddress}</div>
                <div className="text-xs text-[#64748B]">
                  {order.city}, {order.district}
                </div>
              </div>

              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-1 text-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#2563EB] mb-1.5">
                  Fulfillment &amp; Payment
                </div>
                <div className="text-[#0F172A]">
                  Payment: <strong>{order.paymentMethod}</strong> ({order.paymentStatus})
                </div>
                <div className="text-[#64748B]">
                  Courier: <strong className="text-[#0F172A]">{order.courierPartner || "Pending"}</strong>
                </div>
                <div className="text-[#64748B]">
                  Tracking #: <strong className="text-[#0F172A] font-mono">{order.trackingNo || "Not Assigned"}</strong>
                </div>
                <div className="text-[#64748B]">
                  Channel: <strong className="text-[#0F172A]">{order.source}</strong>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0F172A] text-white uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-3">SKU</th>
                    <th className="py-3 px-3 text-right">Qty</th>
                    <th className="py-3 px-3 text-right">Unit Price</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#0F172A]">{item.productName}</div>
                        <div className="text-[11px] text-[#64748B]">{item.variantName}</div>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-[#64748B]">{item.sku}</td>
                      <td className="py-3.5 px-3 text-right font-medium tabular-nums">{item.quantity}</td>
                      <td className="py-3.5 px-3 text-right tabular-nums text-[#334155]">
                        {formatLKR(item.unitPrice)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold tabular-nums text-[#0F172A]">
                        {formatLKR(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Summary Card */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6">
              <div className="text-xs text-[#64748B] space-y-1 max-w-sm">
                <div className="font-medium text-[#0F172A]">
                  Payment Method: {order.paymentMethod}
                </div>
                <p className="italic text-[#64748B]">{organization.receiptFooter}</p>
              </div>

              <div className="w-full sm:w-72 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2 text-xs">
                <div className="flex justify-between text-[#64748B]">
                  <span>Gross Total</span>
                  <span className="tabular-nums text-[#0F172A]">{formatLKR(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <span>Delivery Fee</span>
                  <span className="tabular-nums text-[#0F172A]">{formatLKR(order.deliveryFee)}</span>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between text-[#64748B]">
                    <span>Discount</span>
                    <span className="tabular-nums text-[#DC2626]">-{formatLKR(order.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-[#CBD5E1] text-sm font-bold text-[#0F172A]">
                  <span>GRAND TOTAL</span>
                  <span className="tabular-nums">{formatLKR(order.total)}</span>
                </div>
                <div className="flex justify-between text-[#047857] font-semibold">
                  <span>Total Paid</span>
                  <span className="tabular-nums">{formatLKR(order.paidAmount)}</span>
                </div>
                <div className="flex justify-between items-center rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 text-xs font-bold text-[#1D4ED8]">
                  <span>BALANCE DUE</span>
                  <span className="tabular-nums">{formatLKR(balanceDue)}</span>
                </div>
              </div>
            </div>

            {/* Footer Metadata */}
            <div className="pt-5 border-t border-dashed border-[#CBD5E1] flex flex-wrap justify-between items-center gap-2 text-[11px] text-[#64748B]">
              <span>Printed On: {formatSLDateTime(new Date())} (SLST)</span>
              <span>{organization.name} • Powered by Velo OMS</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function InvoiceDocumentPage() {
  return (
    <Suspense
      fallback={
        <div className="velo-card p-10 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
        </div>
      }
    >
      <InvoiceViewerContent />
    </Suspense>
  );
}
