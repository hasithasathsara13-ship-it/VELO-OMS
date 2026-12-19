"use client";

import React, { useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatSLDate, todaySLISO } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";
import { InventoryQuickBar } from "@/components/inventory/InventoryQuickBar";

export default function CustomerReturnsPage() {
  const { customerReturns, orders, addCustomerReturn } = useOMS();
  const [open, setOpen] = useState(false);
  const [orderId, setOrderId] = useState(orders[0]?.id || "");
  const [disposition, setDisposition] = useState<"Restock Available" | "Damaged / Quarantine">("Restock Available");
  const [reason, setReason] = useState("Courier RTO — Customer unreachable");

  const liveReturnedOrders = orders.filter((o) => !o.isDraft && o.status === "Return");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const order = orders.find((o) => o.id === orderId) || orders[0];
    const item = order?.items[0];
    if (!order || !item) return;
    addCustomerReturn({
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      date: todaySLISO(),
      productName: item.productName,
      variantName: item.variantName,
      quantity: item.quantity,
      disposition,
      reason,
      status: "Processed",
    });
    setOpen(false);
  };

  return (
    <div className="space-y-5">
      <InventoryQuickBar />

      <div className="flex justify-between items-center">
        <p className="text-sm text-[#64748B]">Process RTO (Return to Origin) parcels & exchanges into Available stock or Damaged/Quarantine</p>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> Log Customer Return / RTO
        </Button>
      </div>

      <div className="velo-card p-5 overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[780px]">
          <thead>
            <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase">
              <th className="py-3 px-3">Return #</th>
              <th className="py-3 px-3">Order # & Customer</th>
              <th className="py-3 px-3">Item Returned</th>
              <th className="py-3 px-3">Disposition</th>
              <th className="py-3 px-3">Reason</th>
              <th className="py-3 px-3 text-right">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {liveReturnedOrders.length === 0 && customerReturns.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                  No returned orders or RTO parcels recorded yet.
                </td>
              </tr>
            )}
            {liveReturnedOrders.map((o) => (
              <tr key={`live-ret-${o.id}`} className="hover:bg-[#F8FAFC]">
                <td className="py-3.5 px-3 font-mono text-xs font-semibold text-[#DC2626]">RTO-LIVE</td>
                <td className="py-3.5 px-3">
                  <div className="font-semibold text-[#0F172A]">{o.orderNumber} • {o.customerName}</div>
                  <div className="text-xs text-[#64748B] tabular-nums">{o.customerPhone}</div>
                </td>
                <td className="py-3.5 px-3 text-xs">
                  {o.items.map((i) => `${i.quantity}× ${i.productName}`).join(", ")}
                </td>
                <td className="py-3.5 px-3">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]">
                    <RotateCcw className="w-3 h-3" /> Courier Returned (Deducted from P&amp;L)
                  </span>
                </td>
                <td className="py-3.5 px-3 text-xs text-[#64748B]">{o.notes || `${o.courierPartner} RTO`}</td>
                <td className="py-3.5 px-3 text-right text-xs tabular-nums text-[#64748B]">{formatSLDate(o.orderDate)}</td>
              </tr>
            ))}
            {customerReturns.map((cr) => (
              <tr key={cr.id} className="hover:bg-[#F8FAFC]">
                <td className="py-3.5 px-3 font-mono font-semibold">{cr.returnNumber}</td>
                <td className="py-3.5 px-3">
                  <div className="font-semibold text-[#0F172A]">{cr.orderNumber} • {cr.customerName}</div>
                  <div className="text-xs text-[#64748B] tabular-nums">{cr.customerPhone}</div>
                </td>
                <td className="py-3.5 px-3 text-xs">
                  <strong>{cr.quantity}×</strong> {cr.productName} ({cr.variantName})
                </td>
                <td className="py-3.5 px-3">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border",
                      cr.disposition === "Restock Available"
                        ? "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]"
                        : "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                    )}
                  >
                    <RotateCcw className="w-3 h-3" /> {cr.disposition}
                  </span>
                </td>
                <td className="py-3.5 px-3 text-xs text-[#64748B]">{cr.reason}</td>
                <td className="py-3.5 px-3 text-right text-xs tabular-nums text-[#64748B]">{formatSLDate(cr.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Process Customer Return / RTO" subtitle="Choose whether returned units go back to sellable stock or damaged quarantine">
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-medium text-[#475569]">
            Select Order
            <Select value={orderId} onChange={(e) => setOrderId(e.target.value)} className="mt-1">
              {orders.filter((o) => !o.isDraft).slice(0, 150).map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber} — {o.customerName} ({o.city})</option>
              ))}
            </Select>
          </label>
          <label className="block text-xs font-medium text-[#475569]">
            Stock Disposition
            <Select value={disposition} onChange={(e) => setDisposition(e.target.value as "Restock Available" | "Damaged / Quarantine")} className="mt-1">
              <option value="Restock Available">Restock into Available Sellable Stock</option>
              <option value="Damaged / Quarantine">Move to Damaged / Quarantine (Do not restock)</option>
            </Select>
          </label>
          <label className="block text-xs font-medium text-[#475569]">
            Return Reason
            <Input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Confirm Return</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
