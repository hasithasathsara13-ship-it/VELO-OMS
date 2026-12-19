"use client";

import React, { useState, useEffect } from "react";
import { Plus } from "lucide-react";
import { useOMS } from "@/lib/store";
import { formatLKR, formatSLDate, todaySLISO } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";
import { InventoryQuickBar } from "@/components/inventory/InventoryQuickBar";

export default function SupplierReturnsPage() {
  const { supplierReturns, suppliers, products, branches, addSupplierReturn } = useOMS();
  const [open, setOpen] = useState(false);
  const [supplierName, setSupplierName] = useState(suppliers[0]?.name || "");
  const [branchName, setBranchName] = useState(branches[0]?.name || "Main BR1");
  const [selectedVariantId, setSelectedVariantId] = useState(products[0]?.variants[0]?.id || "");
  const [qty, setQty] = useState(2);
  const [reason, setReason] = useState("Defective unit found during packing QC");

  useEffect(() => {
    if (!selectedVariantId && products[0]?.variants[0]?.id) {
      setSelectedVariantId(products[0].variants[0].id);
    }
  }, [products, selectedVariantId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = products.find((prod) => prod.variants.some((v) => v.id === selectedVariantId)) || products[0];
    const v = p?.variants.find((vr) => vr.id === selectedVariantId) || p?.variants[0];
    if (!p || !v) return;
    addSupplierReturn({
      supplierName: supplierName.trim() || "Direct Supplier",
      branchName,
      date: todaySLISO(),
      productName: p.name,
      variantName: v.name,
      quantity: qty,
      creditAmount: qty * v.costPrice,
      reason,
      status: "Pending",
    });
    setOpen(false);
  };

  return (
    <div className="space-y-5">
      <InventoryQuickBar />

      <div className="flex justify-between items-center">
        <p className="text-sm text-[#64748B]">Return damaged or unsold inventory to suppliers and adjust payables</p>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> New Supplier Return
        </Button>
      </div>

      <div className="velo-card p-5 overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[760px]">
          <thead>
            <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase">
              <th className="py-3 px-3">Return #</th>
              <th className="py-3 px-3">Supplier</th>
              <th className="py-3 px-3">Product & Variant</th>
              <th className="py-3 px-3 text-right">Qty</th>
              <th className="py-3 px-3 text-right">Credit Note</th>
              <th className="py-3 px-3">Reason</th>
              <th className="py-3 px-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {supplierReturns.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                  No supplier returns recorded yet. Recording a return deducts On-Hand stock and syncs live to Velo.ai.
                </td>
              </tr>
            )}
            {supplierReturns.map((sr) => (
              <tr key={sr.id} className="hover:bg-[#F8FAFC]">
                <td className="py-3.5 px-3 font-mono font-semibold">{sr.returnNumber}</td>
                <td className="py-3.5 px-3">
                  <div className="font-medium">{sr.supplierName}</div>
                  <div className="text-xs text-[#64748B]">{sr.branchName} • {formatSLDate(sr.date)}</div>
                </td>
                <td className="py-3.5 px-3 text-xs">
                  <div className="font-semibold text-[#0F172A]">{sr.productName}</div>
                  <div className="text-[#64748B]">{sr.variantName}</div>
                </td>
                <td className="py-3.5 px-3 text-right font-bold tabular-nums">{sr.quantity}</td>
                <td className="py-3.5 px-3 text-right font-semibold tabular-nums">{formatLKR(sr.creditAmount)}</td>
                <td className="py-3.5 px-3 text-xs text-[#64748B]">{sr.reason}</td>
                <td className="py-3.5 px-3 text-right">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#ECFDF5] text-[#047857]">
                    {sr.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Supplier Return" subtitle="Deducts stock from On-Hand, syncs live to Velo.ai chatbot, and tracks supplier credit">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Supplier
              {suppliers.length > 0 ? (
                <Select value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className="mt-1">
                  {suppliers.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                </Select>
              ) : (
                <Input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className="mt-1" placeholder="Supplier name" />
              )}
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Branch
              <Select value={branchName} onChange={(e) => setBranchName(e.target.value)} className="mt-1">
                {branches.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}
              </Select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="col-span-2 text-xs font-medium text-[#475569]">
              Product &amp; Variant
              <Select value={selectedVariantId} onChange={(e) => setSelectedVariantId(e.target.value)} className="mt-1">
                {products.flatMap((p) =>
                  p.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {p.name} — {v.name} (Stock: {v.onHand})
                    </option>
                  ))
                )}
              </Select>
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Quantity
              <Input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[#475569]">
            Reason
            <Input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Record Return</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
