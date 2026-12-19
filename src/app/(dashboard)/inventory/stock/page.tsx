"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Layers,
  Minus,
  Plus,
  Check,
  Loader2,
  Search,
  Sparkles,
  Ban,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDate } from "@/lib/format";
import { Input, Select } from "@/components/ui/primitives";
import { InventoryQuickBar } from "@/components/inventory/InventoryQuickBar";

export default function InventoryStockPage() {
  const { products, branches, updateVariantStock, notify } = useOMS();
  const [branchFilter, setBranchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [expandedVariants, setExpandedVariants] = useState<string[]>([]);

  // Live stock / cost / price edit drafts per variant
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [costDrafts, setCostDrafts] = useState<Record<string, number>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, number>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingProductId, setSavingProductId] = useState<string | null>(null);

  const toggleVariant = (id: string) => {
    setExpandedVariants((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSaveSingle = async (
    productId: string,
    variantId: string,
    defaults: { onHand: number; costPrice: number; sellingPrice: number }
  ) => {
    setSavingId(variantId);
    await updateVariantStock(productId, variantId, {
      onHand: stockDrafts[variantId] ?? defaults.onHand,
      costPrice: costDrafts[variantId] ?? defaults.costPrice,
      sellingPrice: priceDrafts[variantId] ?? defaults.sellingPrice,
    });
    setSavingId(null);
  };

  const handleSetOutOfStock = async (productId: string, variantId: string) => {
    setStockDrafts((d) => ({ ...d, [variantId]: 0 }));
    setSavingId(variantId);
    await updateVariantStock(productId, variantId, { onHand: 0 });
    setSavingId(null);
  };

  const handleSaveAllForProduct = async (productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    setSavingProductId(productId);
    let changedCount = 0;
    for (const v of product.variants) {
      const nextStock = stockDrafts[v.id] ?? v.onHand;
      const nextCost = costDrafts[v.id] ?? v.costPrice;
      const nextPrice = priceDrafts[v.id] ?? v.sellingPrice;
      if (nextStock !== v.onHand || nextCost !== v.costPrice || nextPrice !== v.sellingPrice) {
        await updateVariantStock(productId, v.id, {
          onHand: nextStock,
          costPrice: nextCost,
          sellingPrice: nextPrice,
        });
        changedCount += 1;
      }
    }
    setSavingProductId(null);
    if (changedCount === 0) notify("All variant stocks are already synced with Velo.ai");
  };

  return (
    <div className="space-y-5">
      <InventoryQuickBar />

      {/* Live Sync Notice + Filter Bar */}
      <div className="velo-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product or variant..."
              className="pl-10"
            />
          </div>
          <div className="w-44">
            <Select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
              <option value="all">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          </div>
          <div className="w-44">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All stock</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="LOW_STOCK">Low Stock</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
            </Select>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-medium text-[#1D4ED8]">
          <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
          Live Two-Way Sync with Velo.ai Chatbot
        </div>
      </div>

      {/* Product Stock Cards with Live Editable Variant Quantities */}
      <div className="space-y-4">
        {products
          .filter((p) => !p.archived)
          .filter((p) => {
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            return (
              p.name.toLowerCase().includes(q) ||
              p.variants.some((v) => v.name.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q))
            );
          })
          .map((product) => {
            const visibleVariants = product.variants.filter((v) => {
              const onHand = stockDrafts[v.id] ?? v.onHand;
              const avail = Math.max(0, onHand - v.committed);
              if (statusFilter === "IN_STOCK") return avail > v.lowStockThreshold;
              if (statusFilter === "LOW_STOCK") return avail > 0 && avail <= v.lowStockThreshold;
              if (statusFilter === "OUT_OF_STOCK") return avail <= 0;
              return true;
            });
            if (visibleVariants.length === 0) return null;

            const totalOnHand = visibleVariants.reduce((s, v) => s + (stockDrafts[v.id] ?? v.onHand), 0);
            const hasAnyDirty = product.variants.some(
              (v) =>
                (stockDrafts[v.id] !== undefined && stockDrafts[v.id] !== v.onHand) ||
                (costDrafts[v.id] !== undefined && costDrafts[v.id] !== v.costPrice) ||
                (priceDrafts[v.id] !== undefined && priceDrafts[v.id] !== v.sellingPrice)
            );

            return (
              <div key={product.id} className="velo-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF2F7]">
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A]">{product.name}</h3>
                    <div className="text-xs text-[#64748B]">
                      {product.categoryName} • {visibleVariants.length} variants
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {hasAnyDirty && (
                      <button
                        type="button"
                        disabled={savingProductId === product.id}
                        onClick={() => void handleSaveAllForProduct(product.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs cursor-pointer"
                      >
                        {savingProductId === product.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        Sync All Changes to Velo.ai
                      </button>
                    )}
                    <span className="px-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold tabular-nums">
                      Total On Hand: {totalOnHand} {product.uom}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[920px]">
                    <thead className="text-[#94A3B8] uppercase border-b border-[#EEF2F7]">
                      <tr>
                        <th className="py-2.5 px-2">Variant</th>
                        <th className="py-2.5 px-2 text-center">Edit On Hand (Live Bot Sync)</th>
                        <th className="py-2.5 px-2 text-right">Committed</th>
                        <th className="py-2.5 px-2 text-right">Available</th>
                        <th className="py-2.5 px-2 text-right">Cost (COGS)</th>
                        <th className="py-2.5 px-2 text-right">Price (LKR)</th>
                        <th className="py-2.5 px-2">Status</th>
                        <th className="py-2.5 px-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {visibleVariants.map((v) => {
                        const draftStock = stockDrafts[v.id] ?? v.onHand;
                        const draftCost = costDrafts[v.id] ?? v.costPrice;
                        const draftPrice = priceDrafts[v.id] ?? v.sellingPrice;
                        const avail = Math.max(0, draftStock - v.committed);
                        const statusLabel =
                          avail <= 0 ? "Out of Stock" : avail <= v.lowStockThreshold ? "Low Stock" : "In Stock";
                        const expanded = expandedVariants.includes(v.id);
                        const dirty =
                          draftStock !== v.onHand ||
                          draftCost !== v.costPrice ||
                          draftPrice !== v.sellingPrice;
                        const busy = savingId === v.id;
                        const filteredBatches = v.batches.filter(
                          (b) => branchFilter === "all" || b.branchId === branchFilter
                        );

                        return (
                          <React.Fragment key={v.id}>
                            <tr className={cn("hover:bg-[#F8FAFC]", dirty && "bg-[#EFF6FF]/60")}>
                              <td className="py-3 px-2">
                                <div className="flex items-center gap-2.5">
                                  {v.imageUrl ? (
                                    <img
                                      src={v.imageUrl}
                                      alt={v.name}
                                      className="h-8 w-8 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                                    />
                                  ) : (
                                    <div className="h-8 w-8 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-bold text-[#475569] flex items-center justify-center shrink-0">
                                      {v.name.slice(0, 2)}
                                    </div>
                                  )}
                                  <div>
                                    <div className="font-semibold text-[#0F172A]">{v.name}</div>
                                    <div className="font-mono text-[10px] text-[#64748B]">{v.sku}</div>
                                  </div>
                                </div>
                              </td>

                              {/* Inline On Hand Stock Editor */}
                              <td className="py-3 px-2">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStockDrafts((d) => ({ ...d, [v.id]: Math.max(0, draftStock - 1) }))
                                    }
                                    className="h-7 w-7 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F7] flex items-center justify-center cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <input
                                    type="number"
                                    min={0}
                                    value={draftStock}
                                    onChange={(e) =>
                                      setStockDrafts((d) => ({
                                        ...d,
                                        [v.id]: Math.max(0, Math.trunc(Number(e.target.value))),
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") void handleSaveSingle(product.id, v.id, v);
                                    }}
                                    className="w-16 rounded-lg bg-white border border-[#CBD5E1] px-2 py-1 text-center text-xs font-bold tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStockDrafts((d) => ({ ...d, [v.id]: draftStock + 1 }))
                                    }
                                    className="h-7 w-7 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F7] flex items-center justify-center cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>

                              <td className="py-3 px-2 text-right font-semibold text-[#B45309] tabular-nums">
                                {v.committed}
                              </td>
                              <td
                                className={cn(
                                  "py-3 px-2 text-right font-bold tabular-nums",
                                  avail <= 0 ? "text-[#DC2626]" : "text-[#047857]"
                                )}
                              >
                                {avail}
                              </td>

                              <td className="py-3 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  value={draftCost}
                                  onChange={(e) =>
                                    setCostDrafts((d) => ({ ...d, [v.id]: Math.max(0, Number(e.target.value)) }))
                                  }
                                  className="w-22 rounded-lg bg-white border border-[#CBD5E1] px-2 py-1 text-right text-xs tabular-nums"
                                />
                              </td>

                              <td className="py-3 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  value={draftPrice}
                                  onChange={(e) =>
                                    setPriceDrafts((d) => ({ ...d, [v.id]: Math.max(0, Number(e.target.value)) }))
                                  }
                                  className="w-22 rounded-lg bg-white border border-[#CBD5E1] px-2 py-1 text-right text-xs font-semibold tabular-nums"
                                />
                              </td>

                              <td className="py-3 px-2">
                                <span
                                  className={cn(
                                    "px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap",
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
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy || !dirty}
                                    onClick={() => void handleSaveSingle(product.id, v.id, v)}
                                    className={cn(
                                      "inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed",
                                      dirty
                                        ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                                        : "bg-[#EEF2F7] text-[#94A3B8]"
                                    )}
                                  >
                                    {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                    {dirty ? "Sync Bot" : "Synced"}
                                  </button>

                                  {draftStock > 0 && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleSetOutOfStock(product.id, v.id)}
                                      title="Mark Out of Stock (0) in Velo.ai Bot"
                                      className="p-1.5 rounded-full bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] cursor-pointer"
                                    >
                                      <Ban className="w-3 h-3" />
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => toggleVariant(v.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-[11px] text-[#475569] cursor-pointer"
                                    title="View Stock Batches"
                                  >
                                    <Layers className="w-3 h-3 text-[#2563EB]" />
                                    {filteredBatches.length}
                                    {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {expanded && (
                              <tr>
                                <td colSpan={8} className="bg-[#F8FAFC] p-3">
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
                                      No GRN batches logged yet for this variant. Edit On Hand directly above or log a GRN under Receiving.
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
        {products.length === 0 && (
          <div className="velo-card p-12 text-center text-sm text-[#64748B]">
            No inventory loaded yet. Sign in with your Velo.ai account to manage live product stock.
          </div>
        )}
      </div>
    </div>
  );
}
