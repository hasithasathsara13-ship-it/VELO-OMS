"use client";

import React, { useState, useEffect } from "react";
import { Plus, PackageCheck, Building2, MapPin } from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDate, todaySLISO } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";
import { InventoryQuickBar } from "@/components/inventory/InventoryQuickBar";

export default function InventoryReceivingPage() {
  const { grns, branches, suppliers, products, addGRN } = useOMS();
  const [scope, setScope] = useState<"company" | "branch">("company");
  const [selectedBranchId, setSelectedBranchId] = useState(branches[0]?.id || "br-main");
  const [newOpen, setNewOpen] = useState(false);

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [customSupplier, setCustomSupplier] = useState("");
  const [grnBranchId, setGrnBranchId] = useState(branches[0]?.id || "br-main");
  const [variantId, setVariantId] = useState(products[0]?.variants[0]?.id || "");
  const [qty, setQty] = useState(25);
  const [unitCost, setUnitCost] = useState(1450);
  const [batchNo, setBatchNo] = useState(`B26-${Math.floor(200 + Math.random() * 700)}`);
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!variantId && products[0]?.variants[0]?.id) {
      setVariantId(products[0].variants[0].id);
      setUnitCost(products[0].variants[0].costPrice || 0);
    }
  }, [products, variantId]);

  useEffect(() => {
    if (!supplierId && suppliers[0]?.id) setSupplierId(suppliers[0].id);
  }, [suppliers, supplierId]);

  useEffect(() => {
    if (branches[0]?.id && !branches.some((b) => b.id === grnBranchId)) {
      setGrnBranchId(branches[0].id);
    }
  }, [branches, grnBranchId]);

  const visibleGrns = scope === "company" ? grns : grns.filter((g) => g.branchId === selectedBranchId);

  const handleCreateGRN = (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === supplierId) || suppliers[0];
    const branch = branches.find((b) => b.id === grnBranchId) || branches[0];
    const prod = products.find((p) => p.variants.some((v) => v.id === variantId)) || products[0];
    const variant = prod?.variants.find((v) => v.id === variantId) || prod?.variants[0];
    if (!branch || !prod || !variant) return;

    addGRN({
      branchId: branch.id,
      branchName: branch.name,
      supplierId: supplier?.id || "sup-direct",
      supplierName: supplier?.name || customSupplier.trim() || "Direct Supplier",
      receivedDate: todaySLISO(),
      totalCost: qty * unitCost,
      status: "Received",
      notes,
      items: [
        {
          productId: prod.id,
          variantId: variant.id,
          productName: prod.name,
          variantName: variant.name,
          quantity: qty,
          unitCost,
          batchNumber: batchNo,
          expiryDate: expiryDate || undefined,
        },
      ],
    });
    setNewOpen(false);
    setNotes("");
  };

  return (
    <div className="space-y-5">
      <InventoryQuickBar />

      {/* List Scope Radio Cards + Receiving Branch Selector + New GRN */}
      <div className="velo-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setScope("company")}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-2xl border text-left transition-all cursor-pointer",
              scope === "company"
                ? "bg-[#EFF6FF] border-[#2563EB] text-[#0F172A]"
                : "bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]"
            )}
          >
            <Building2 className="w-4 h-4 text-[#2563EB]" />
            <div>
              <div className="text-xs font-semibold">Entire company</div>
              <div className="text-[11px] text-[#64748B]">All branches combined</div>
            </div>
          </button>

          <button
            onClick={() => setScope("branch")}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-2xl border text-left transition-all cursor-pointer",
              scope === "branch"
                ? "bg-[#EFF6FF] border-[#2563EB] text-[#0F172A]"
                : "bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]"
            )}
          >
            <MapPin className="w-4 h-4 text-[#2563EB]" />
            <div>
              <div className="text-xs font-semibold">One branch</div>
              <div className="text-[11px] text-[#64748B]">Filter by receiving hub</div>
            </div>
          </button>

          {scope === "branch" && (
            <div className="w-52">
              <Select value={selectedBranchId} onChange={(e) => setSelectedBranchId(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </div>
          )}
        </div>

        <Button variant="primary" size="md" onClick={() => setNewOpen(true)}>
          <Plus className="w-4 h-4" /> New GRN
        </Button>
      </div>

      {/* GRN History Table */}
      <div className="velo-card p-5 overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[780px]">
          <thead>
            <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase">
              <th className="py-3 px-3">GRN Number</th>
              <th className="py-3 px-3">Supplier</th>
              <th className="py-3 px-3">Receiving Branch</th>
              <th className="py-3 px-3">Received Date</th>
              <th className="py-3 px-3">Items & Batches</th>
              <th className="py-3 px-3 text-right">Total Purchase Cost</th>
              <th className="py-3 px-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {visibleGrns.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                  No Goods Receiving Notes recorded yet. Click &ldquo;New GRN&rdquo; to receive supplier stock and auto-sync On-Hand quantities to Velo.ai.
                </td>
              </tr>
            )}
            {visibleGrns.map((grn) => (
              <tr key={grn.id} className="hover:bg-[#F8FAFC]">
                <td className="py-3.5 px-3 font-mono font-semibold text-[#0F172A]">{grn.grnNumber}</td>
                <td className="py-3.5 px-3 font-medium">{grn.supplierName}</td>
                <td className="py-3.5 px-3 text-xs text-[#64748B]">{grn.branchName}</td>
                <td className="py-3.5 px-3 text-xs tabular-nums text-[#64748B]">{formatSLDate(grn.receivedDate)}</td>
                <td className="py-3.5 px-3 text-xs">
                  {grn.items.map((i, idx) => (
                    <div key={idx}>
                      <strong>{i.quantity}×</strong> {i.productName} ({i.variantName}) •{" "}
                      <span className="font-mono text-[#64748B]">{i.batchNumber}</span>
                    </div>
                  ))}
                </td>
                <td className="py-3.5 px-3 text-right font-semibold tabular-nums">{formatLKR(grn.totalCost)}</td>
                <td className="py-3.5 px-3 text-right">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#ECFDF5] text-[#047857]">
                    <PackageCheck className="w-3 h-3" /> {grn.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Record New GRN Modal */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Record Goods Receiving Note (GRN)" subtitle="Automatically increments On-Hand stock & syncs live to your Velo.ai WhatsApp chatbot">
        <form onSubmit={handleCreateGRN} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Supplier
              {suppliers.length > 0 ? (
                <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="mt-1">
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              ) : (
                <Input
                  value={customSupplier}
                  onChange={(e) => setCustomSupplier(e.target.value)}
                  className="mt-1"
                  placeholder="Supplier name (or Direct Supplier)"
                />
              )}
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Receiving Branch
              <Select value={grnBranchId} onChange={(e) => setGrnBranchId(e.target.value)} className="mt-1">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </label>
          </div>
          <label className="block text-xs font-medium text-[#475569]">
            Product Variant
            <Select value={variantId} onChange={(e) => setVariantId(e.target.value)} className="mt-1">
              {products.flatMap((p) =>
                p.variants.map((v) => (
                  <option key={v.id} value={v.id}>{p.name} — {v.name} ({v.sku})</option>
                ))
              )}
            </Select>
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Quantity *
              <Input type="number" min={1} required value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Unit Cost (Rs) *
              <Input type="number" min={0} required value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value))} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Batch Number *
              <Input required value={batchNo} onChange={(e) => setBatchNo(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Expiry Date
              <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[#475569]">
            Notes
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" placeholder="Supplier invoice # or QC check remarks" />
          </label>
          <div className="flex justify-between items-center pt-3 border-t border-[#EEF2F7]">
            <span className="text-sm font-bold tabular-nums">Total GRN Cost: {formatLKR(qty * unitCost)}</span>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setNewOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary">Confirm & Receive Stock</Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
