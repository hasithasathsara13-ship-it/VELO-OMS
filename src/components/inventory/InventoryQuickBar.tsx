"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as XLSX from "xlsx";
import {
  Upload,
  ClipboardCheck,
  Download,
  PackagePlus,
  Undo2,
  RotateCcw,
  Clock,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, todaySLISO } from "@/lib/format";
import { downloadExcelSheet } from "@/lib/excel";
import { Modal } from "@/components/ui/primitives";

export function InventoryQuickBar() {
  const pathname = usePathname();
  const { products, updateVariantStock, notify } = useOMS();
  const [reorderOpen, setReorderOpen] = useState(false);

  const handleDownloadSnapshot = () => {
    const rows = products.flatMap((p) =>
      p.variants.map((v) => ({
        Product: p.name,
        Variant: v.name,
        SKU: v.sku,
        "On Hand": v.onHand,
        Committed: v.committed,
        Available: Math.max(0, v.onHand - v.committed),
        Incoming: v.incoming,
        "Unit Cost (LKR)": v.costPrice,
        "Selling Price (LKR)": v.sellingPrice,
        "Stock Value (LKR)": v.onHand * v.costPrice,
      }))
    );
    downloadExcelSheet(`Velo-OMS-Inventory-Snapshot-${todaySLISO()}`, "Snapshot", rows);
    notify("Inventory Snapshot (.xlsx) downloaded");
  };

  const handleUploadStockCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
      let updated = 0;
      for (const r of rows) {
        const sku = String(r.SKU || r.sku || "").trim().toLowerCase();
        const variantLabel = String(r.Variant || r.variant || "").trim().toLowerCase();
        const prodName = String(r.Product || r.product || "").trim().toLowerCase();
        const qty = Number(r["On Hand"] ?? r.Stock ?? r.Quantity ?? r.stock);
        if (!Number.isFinite(qty) || qty < 0) continue;

        for (const p of products) {
          for (const v of p.variants) {
            const matched =
              (sku && v.sku.toLowerCase() === sku) ||
              (prodName &&
                p.name.toLowerCase() === prodName &&
                (!variantLabel || v.name.toLowerCase() === variantLabel));
            if (matched) {
              await updateVariantStock(p.id, v.id, { onHand: Math.trunc(qty) });
              updated += 1;
            }
          }
        }
      }
      notify(`Updated & synced ${updated} variant stocks to Velo.ai from ${file.name}`);
    } catch {
      notify("Upload CSV/Excel with Product, Variant (or SKU), and On Hand / Stock columns.");
    }
    e.target.value = "";
  };

  const reorderItems = products.flatMap((p) =>
    p.variants
      .filter((v) => !v.isUnlimitedStock && Math.max(0, v.onHand - v.committed) <= v.lowStockThreshold)
      .map((v) => ({
        productName: p.name,
        variantName: v.name,
        sku: v.sku,
        available: Math.max(0, v.onHand - v.committed),
        recommendedQty: Math.max(20, v.lowStockThreshold * 4),
      }))
  );

  const links = [
    { label: "Stock", href: "/inventory/stock", icon: ClipboardCheck },
    { label: "Goods Receiving Notes", href: "/inventory/receiving", icon: PackagePlus },
    { label: "Supplier returns", href: "/inventory/supplier-returns", icon: Undo2 },
    { label: "Customer returns", href: "/inventory/customer-returns", icon: RotateCcw },
    { label: "Expiring lots", href: "/inventory/expiring-lots", icon: Clock },
  ];

  return (
    <>
      <div className="velo-card p-3 flex flex-wrap items-center gap-2">
        {links.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                active
                  ? "bg-[#0F172A] text-white"
                  : "bg-[#F8FAFC] text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] border border-[#E2E8F0]"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </Link>
          );
        })}

        <div className="h-4 w-px bg-[#E2E8F0] mx-1 hidden sm:block" />

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] cursor-pointer">
          <Upload className="w-3.5 h-3.5" /> Upload Stock CSV
          <input type="file" accept=".csv,.xlsx" onChange={handleUploadStockCsv} className="hidden" />
        </label>

        <button
          onClick={handleDownloadSnapshot}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Download Snapshot
        </button>

        <button
          onClick={() => setReorderOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" /> Reorder suggestions ({reorderItems.length})
        </button>
      </div>

      <Modal
        open={reorderOpen}
        onClose={() => setReorderOpen(false)}
        title="AI Reorder Suggestions"
        subtitle="Variants currently Out of Stock or at/below Low Stock Threshold"
      >
        {reorderItems.length > 0 ? (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {reorderItems.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs"
              >
                <div>
                  <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
                    {item.productName} — {item.variantName}
                  </div>
                  <div className="text-[#64748B] font-mono text-[11px]">{item.sku}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-[#DC2626]">{item.available} left</div>
                  <div className="text-[11px] text-[#2563EB] font-semibold">
                    Restock +{item.recommendedQty} pcs
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-xs text-[#64748B]">
            All active variants are healthy above low-stock thresholds!
          </div>
        )}
      </Modal>
    </>
  );
}
