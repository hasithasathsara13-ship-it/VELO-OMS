"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Upload,
  ClipboardCheck,
  ArrowLeftRight,
  Download,
  PackagePlus,
  Undo2,
  RotateCcw,
  Clock,
  Sparkles,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, todaySLISO } from "@/lib/format";
import { downloadExcelSheet } from "@/lib/excel";

export function InventoryQuickBar() {
  const pathname = usePathname();
  const { products, notify } = useOMS();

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
        "Stock Value (LKR)": v.onHand * v.costPrice,
      }))
    );
    downloadExcelSheet(`Velo-OMS-Inventory-Snapshot-${todaySLISO()}`, "Snapshot", rows);
    notify("Inventory Snapshot (.xlsx) downloaded");
  };

  const links = [
    { label: "Stock", href: "/inventory/stock", icon: ClipboardCheck },
    { label: "Goods Receiving Notes", href: "/inventory/receiving", icon: PackagePlus },
    { label: "Supplier returns", href: "/inventory/supplier-returns", icon: Undo2 },
    { label: "Customer returns", href: "/inventory/customer-returns", icon: RotateCcw },
    { label: "Expiring lots", href: "/inventory/expiring-lots", icon: Clock },
  ];

  return (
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

      <button
        onClick={() => notify("Upload Stock CSV ready — select branch & SKU quantities")}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] cursor-pointer"
      >
        <Upload className="w-3.5 h-3.5" /> Upload Stock
      </button>
      <button
        onClick={() => notify("Stock count mode opened for Main BR1")}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] cursor-pointer"
      >
        <ClipboardCheck className="w-3.5 h-3.5" /> Stock count
      </button>
      <button
        onClick={() => notify("Branch transfer initiated (Main BR1 ↔ Kandy Hub BR2)")}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] cursor-pointer"
      >
        <ArrowLeftRight className="w-3.5 h-3.5" /> Branch transfer
      </button>
      <button
        onClick={handleDownloadSnapshot}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" /> Download Snapshot
      </button>
      <button
        onClick={() => notify("AI Reorder Suggestion: Order 40× Brushed Brass Lamp & 25× Sage Green Blender")}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
      >
        <Sparkles className="w-3.5 h-3.5" /> Reorder suggestions
      </button>
    </div>
  );
}
