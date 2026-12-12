"use client";

import React from "react";
import { CheckCircle2, Sparkles, Trash2, MessageSquare, ArrowRight } from "lucide-react";
import { useOMS } from "@/lib/store";
import { formatLKR, formatSLDateTime } from "@/lib/format";
import { Button } from "@/components/ui/primitives";

export default function DraftOrdersPage() {
  const { orders, convertDraftToOrder, deleteOrder, setCopilotOpen } = useOMS();
  const drafts = orders.filter((o) => o.isDraft);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="px-3.5 py-1.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-xs font-semibold">
            {drafts.length} Pending Drafts
          </span>
          <span className="text-xs text-[#64748B]">
            Stock is not reserved until converted to a Confirmed Order
          </span>
        </div>
        <Button variant="primary" size="sm" onClick={() => setCopilotOpen(true)}>
          <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" /> Paste WhatsApp Order in Velo Brain
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {drafts.map((draft) => (
          <div key={draft.id} className="velo-card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">{draft.orderNumber}</span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#0F172A] text-white">
                      <Sparkles className="w-2.5 h-2.5 text-[#60A5FA]" /> {draft.source}
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">{formatSLDateTime(draft.orderDate)}</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-[#0F172A] tabular-nums">{formatLKR(draft.total)}</div>
                  <div className="text-[11px] text-[#64748B]">{draft.paymentMethod}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1">
                <div className="font-semibold text-[#0F172A]">
                  {draft.customerName} • <span className="tabular-nums">{draft.customerPhone}</span>
                </div>
                <div className="text-[#64748B]">{draft.deliveryAddress} ({draft.city})</div>
              </div>

              {draft.notes && (
                <div className="flex items-start gap-2 p-3 rounded-2xl bg-[#EFF6FF] text-xs text-[#1E40AF]">
                  <MessageSquare className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{draft.notes}</span>
                </div>
              )}

              <div className="space-y-1.5">
                {draft.items.map((item) => (
                  <div key={item.id} className="flex justify-between text-xs px-1">
                    <span className="text-[#334155]">
                      {item.quantity}× {item.productName} ({item.variantName})
                    </span>
                    <span className="font-semibold tabular-nums">{formatLKR(item.total)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#EEF2F7]">
              <Button variant="danger" size="sm" onClick={() => deleteOrder(draft.id)}>
                <Trash2 className="w-3.5 h-3.5" /> Discard
              </Button>
              <Button variant="primary" size="sm" onClick={() => convertDraftToOrder(draft.id)}>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                Convert to Confirmed Order
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        ))}

        {drafts.length === 0 && (
          <div className="lg:col-span-2 velo-card p-12 text-center text-sm text-[#64748B]">
            All draft orders have been confirmed! Incoming incomplete WhatsApp orders from Velo.ai will appear here.
          </div>
        )}
      </div>
    </div>
  );
}
