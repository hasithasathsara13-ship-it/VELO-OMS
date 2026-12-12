"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, Layers } from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDate } from "@/lib/format";
import { Select } from "@/components/ui/primitives";
import { InventoryQuickBar } from "@/components/inventory/InventoryQuickBar";

export default function InventoryStockPage() {
  const { products, branches } = useOMS();
  const [branchFilter, setBranchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [expandedVariants, setExpandedVariants] = useState<string[]>(["var-1a", "var-3a"]);

  const toggleVariant = (id: string) => {
    setExpandedVariants((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-5">
      <InventoryQuickBar />

      {/* Filter Bar */}
      <div className="velo-card p-4 flex flex-wrap items-center gap-3">
        <div className="w-56">
          <Select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            <option value="all">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </Select>
        </div>
        <div className="w-56">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All stock</option>
            <option value="IN_STOCK">In Stock</option>
            <option value="LOW_STOCK">Low Stock</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
          </Select>
        </div>
      </div>

      {/* Product Stock Cards */}
      <div className="space-y-4">
        {products
          .filter((p) => !p.archived)
          .map((product) => {
            const visibleVariants = product.variants.filter((v) => {
              const avail = Math.max(0, v.onHand - v.committed);
              if (statusFilter === "IN_STOCK") return avail > v.lowStockThreshold;
              if (statusFilter === "LOW_STOCK") return avail > 0 && avail <= v.lowStockThreshold;
              if (statusFilter === "OUT_OF_STOCK") return avail <= 0;
              return true;
            });
            if (visibleVariants.length === 0) return null;

            const totalOnHand = visibleVariants.reduce((s, v) => s + v.onHand, 0);

            return (
              <div key={product.id} className="velo-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF2F7]">
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A]">{product.name}</h3>
                    <div className="text-xs text-[#64748B]">
                      {product.categoryName} • {visibleVariants.length} variants
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold tabular-nums">
                      Total Stock: {totalOnHand} {product.uom}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[760px]">
                    <thead className="text-[#94A3B8] uppercase border-b border-[#EEF2F7]">
                      <tr>
                        <th className="py-2.5 px-2">Variant Name</th>
                        <th className="py-2.5 px-2 text-right">On Hand</th>
                        <th className="py-2.5 px-2 text-right">Committed</th>
                        <th className="py-2.5 px-2 text-right">Available</th>
                        <th className="py-2.5 px-2 text-right">Incoming</th>
                        <th className="py-2.5 px-2">Status</th>
                        <th className="py-2.5 px-2 text-right">Stock Batches</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {visibleVariants.map((v) => {
                        const avail = Math.max(0, v.onHand - v.committed);
                        const statusLabel =
                          avail <= 0 ? "Out of Stock" : avail <= v.lowStockThreshold ? "Low Stock" : "In Stock";
                        const expanded = expandedVariants.includes(v.id);
                        const filteredBatches = v.batches.filter(
                          (b) => branchFilter === "all" || b.branchId === branchFilter
                        );

                        return (
                          <React.Fragment key={v.id}>
                            <tr className="hover:bg-[#F8FAFC]">
                              <td className="py-3 px-2">
                                <div className="font-semibold text-[#0F172A]">{v.name}</div>
                                <div className="font-mono text-[11px] text-[#64748B]">{v.sku}</div>
                              </td>
                              <td className="py-3 px-2 text-right font-semibold tabular-nums">{v.onHand}</td>
                              <td className="py-3 px-2 text-right font-semibold text-[#B45309] tabular-nums">{v.committed}</td>
                              <td className={cn("py-3 px-2 text-right font-bold tabular-nums", avail <= 0 ? "text-[#DC2626]" : "text-[#047857]")}>
                                {avail}
                              </td>
                              <td className="py-3 px-2 text-right text-[#225EA8] font-medium tabular-nums">+{v.incoming}</td>
                              <td className="py-3 px-2">
                                <span
                                  className={cn(
                                    "px-2.5 py-0.5 rounded-full text-[11px] font-medium border",
                                    statusLabel === "Out of Stock"
                                      ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                                      : statusLabel === "Low Stock"
                                        ? "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                                        : "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]"
                                  )}
                                >
                                  {statusLabel}
                                </span>
                              </td>
                              <td className="py-3 px-2 text-right">
                                <button
                                  onClick={() => toggleVariant(v.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-[11px] font-medium text-[#334155] cursor-pointer"
                                >
                                  <Layers className="w-3 h-3 text-[#2563EB]" />
                                  {filteredBatches.length} batches
                                  {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                                </button>
                              </td>
                            </tr>
                            {expanded && (
                              <tr>
                                <td colSpan={7} className="bg-[#F8FAFC] p-3">
                                  {filteredBatches.length > 0 ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                      {filteredBatches.map((b) => (
                                        <div
                                          key={b.id}
                                          className="bg-white rounded-xl border border-[#E2E8F0] p-3 flex items-center justify-between"
                                        >
                                          <div>
                                            <div className="font-mono font-semibold text-[#0F172A]">Batch {b.batchNumber}</div>
                                            <div className="text-[11px] text-[#64748B]">
                                              {b.supplierName} • Recv {formatSLDate(b.receivedDate)}
                                              {b.expiryDate && (
                                                <span className="text-[#1D4ED8] font-medium"> • Exp {formatSLDate(b.expiryDate)}</span>
                                              )}
                                            </div>
                                          </div>
                                          <div className="text-right">
                                            <div className="font-bold text-[#0F172A] tabular-nums">{b.quantity} units</div>
                                            <div className="text-[11px] text-[#64748B] tabular-nums">Cost {formatLKR(b.unitCost)}</div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="text-center text-[#64748B] py-2">
                                      No active batches in selected branch. Record a GRN to receive stock.
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}
