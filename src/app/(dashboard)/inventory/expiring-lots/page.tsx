"use client";

import React, { useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDate } from "@/lib/format";
import { InventoryQuickBar } from "@/components/inventory/InventoryQuickBar";

export default function ExpiringLotsPage() {
  const { products } = useOMS();
  const [windowDays, setWindowDays] = useState<30 | 60 | 90 | 365>(90);

  const lots = products.flatMap((p) =>
    p.variants.flatMap((v) =>
      v.batches
        .filter((b) => Boolean(b.expiryDate))
        .map((b) => {
          const daysLeft = Math.ceil((new Date(b.expiryDate!).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          return { product: p.name, variant: v.name, sku: v.sku, batch: b, daysLeft };
        })
    )
  ).filter((x) => x.daysLeft <= windowDays).sort((a, b) => a.daysLeft - b.daysLeft);

  return (
    <div className="space-y-5">
      <InventoryQuickBar />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {([30, 60, 90, 365] as const).map((d) => (
            <button
              key={d}
              onClick={() => setWindowDays(d)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors",
                windowDays === d
                  ? "bg-[#0F172A] text-white"
                  : "bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]"
              )}
            >
              {d === 365 ? "All Expiring Lots" : `Within ${d} days`}
            </button>
          ))}
        </div>
        <div className="text-xs text-[#64748B]">{lots.length} tracked batches matching alert window</div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {lots.map((item) => {
          const urgent = item.daysLeft <= 30;
          return (
            <div
              key={item.batch.id}
              className={cn(
                "velo-card p-5 flex items-start justify-between gap-4",
                urgent && "border-[#FECACA] bg-[#FEF2F2]"
              )}
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold",
                      urgent ? "bg-[#FEF2F2] text-[#B91C1C]" : "bg-[#FFFBEB] text-[#B45309]"
                    )}
                  >
                    {urgent ? <AlertTriangle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    {item.daysLeft <= 0 ? "Expired" : `${item.daysLeft} days remaining`}
                  </span>
                  <span className="font-mono text-xs text-[#64748B]">{item.batch.batchNumber}</span>
                </div>
                <h3 className="text-sm font-semibold text-[#0F172A]">{item.product}</h3>
                <p className="text-xs text-[#64748B]">
                  {item.variant} ({item.sku}) • Supplier: {item.batch.supplierName}
                </p>
                <div className="text-xs text-[#475569]">
                  Expiry Date: <strong className="text-[#DC2626]">{formatSLDate(item.batch.expiryDate!)}</strong>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xl font-bold text-[#0F172A] tabular-nums">{item.batch.quantity}</div>
                <div className="text-[11px] text-[#64748B]">units in stock</div>
                <div className="text-xs font-semibold text-[#475569] mt-2 tabular-nums">
                  Val: {formatLKR(item.batch.quantity * item.batch.unitCost)}
                </div>
              </div>
            </div>
          );
        })}
        {lots.length === 0 && (
          <div className="md:col-span-2 velo-card p-10 text-center text-sm text-[#64748B]">
            No batches expiring within the next {windowDays} days.
          </div>
        )}
      </div>
    </div>
  );
}
