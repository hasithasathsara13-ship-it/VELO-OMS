"use client";

import React, { useState } from "react";
import { CheckCircle2, Sparkles, Trash2, MessageSquare, ArrowRight, Plus } from "lucide-react";
import { useOMS } from "@/lib/store";
import { formatLKR, formatSLDateTime, normalizeSLPhone, todaySLISO } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";

export default function DraftOrdersPage() {
  const { orders, products, branches, addOrder, convertDraftToOrder, deleteOrder, setCopilotOpen } = useOMS();
  const drafts = orders.filter((o) => o.isDraft);

  const [newOpen, setNewOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [city, setCity] = useState("Colombo");
  const [variantId, setVariantId] = useState("");
  const [qty, setQty] = useState(1);
  const [deliveryFee, setDeliveryFee] = useState(350);
  const [notes, setNotes] = useState("");

  const handleCreateDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.variants.some((v) => v.id === variantId)) || products[0];
    const variant = prod?.variants.find((v) => v.id === variantId) || prod?.variants[0];
    const subtotal = variant ? variant.sellingPrice * qty : 0;
    const productCost = variant ? variant.costPrice * qty : 0;
    const total = subtotal + deliveryFee;

    addOrder({
      customerId: `cust-${Date.now()}`,
      customerName: customerName.trim(),
      customerPhone: normalizeSLPhone(customerPhone),
      deliveryAddress: deliveryAddress.trim(),
      city: city.trim() || "Colombo",
      district: city.trim() || "Colombo",
      branchId: branches[0]?.id || "br-main",
      orderDate: new Date().toISOString(),
      deliveryDate: todaySLISO(),
      status: "Pending",
      paymentStatus: "Pending",
      paymentMethod: "COD",
      source: "Manual",
      handler: "Staff",
      courierPartner: "Unassigned",
      trackingNo: "",
      priority: false,
      isDraft: true,
      subtotal,
      deliveryFee,
      discount: 0,
      total,
      productCost,
      paidAmount: 0,
      contactAttempts: 0,
      comments: [],
      notes,
      items: variant && prod
        ? [
            {
              id: `di-${Date.now()}`,
              productId: prod.id,
              variantId: variant.id,
              productName: prod.name,
              variantName: variant.name,
              sku: variant.sku,
              quantity: qty,
              unitPrice: variant.sellingPrice,
              unitCost: variant.costPrice,
              total: variant.sellingPrice * qty,
            },
          ]
        : [],
    });

    setNewOpen(false);
    setCustomerName("");
    setCustomerPhone("");
    setDeliveryAddress("");
    setNotes("");
    setQty(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="px-3.5 py-1.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-xs font-semibold">
            {drafts.length} Pending Drafts
          </span>
          <span className="text-xs text-[#64748B]">
            Stock is not reserved until converted to a Confirmed Order (syncs live to Velo.ai)
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setCopilotOpen(true)}>
            <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" /> Paste WhatsApp Order in Velo Brain
          </Button>
          <Button variant="primary" size="sm" onClick={() => setNewOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> New Draft
          </Button>
        </div>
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
            No pending draft orders. Click &ldquo;New Draft&rdquo; or paste an incomplete WhatsApp message into Velo Brain to hold an order before confirming.
          </div>
        )}
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Create Draft Order" subtitle="Hold incomplete WhatsApp or phone orders before pushing live to Velo.ai">
        <form onSubmit={handleCreateDraft} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Customer Name *
              <Input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="mt-1" placeholder="e.g. Nimal Perera" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Phone (+94 / 07X) *
              <Input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="mt-1" placeholder="0771234567" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="col-span-2 text-xs font-medium text-[#475569]">
              Delivery Address *
              <Input required value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} className="mt-1" placeholder="Street, Town" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              City *
              <Input required value={city} onChange={(e) => setCity(e.target.value)} className="mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="col-span-2 text-xs font-medium text-[#475569]">
              Product Variant
              <Select value={variantId} onChange={(e) => setVariantId(e.target.value)} className="mt-1">
                {products.flatMap((p) =>
                  p.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {p.name} — {v.name} ({formatLKR(v.sellingPrice)})
                    </option>
                  ))
                )}
              </Select>
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Qty
              <Input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Delivery Fee (Rs)
              <Input type="number" min={0} value={deliveryFee} onChange={(e) => setDeliveryFee(Number(e.target.value))} className="mt-1" />
            </label>
            <label className="col-span-2 text-xs font-medium text-[#475569]">
              WhatsApp / Call Notes
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" placeholder="e.g. Waiting for customer landmark confirmation" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save as Draft</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
