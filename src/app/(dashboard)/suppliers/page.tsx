"use client";

import React, { useState } from "react";
import { Plus, Building2, Phone, Mail } from "lucide-react";
import { useOMS } from "@/lib/store";
import { formatLKR, normalizeSLPhone } from "@/lib/format";
import { Button, Input, Modal } from "@/components/ui/primitives";

export default function SuppliersPage() {
  const { suppliers, addSupplier } = useOMS();
  const [open, setOpen] = useState(false);

  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("Colombo 11");
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [unpaidBalance, setUnpaidBalance] = useState(0);

  const totalUnpaid = suppliers.reduce((s, x) => s + x.unpaidBalance, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    addSupplier({
      name,
      contactPerson,
      phone: normalizeSLPhone(phone),
      email,
      city,
      paymentTerms,
      unpaidBalance: Number(unpaidBalance),
    });
    setOpen(false);
    setName("");
    setContactPerson("");
    setPhone("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#E2E8F0] text-xs font-medium">
            {suppliers.length} Active Suppliers
          </span>
          <span className="px-3.5 py-1.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold tabular-nums">
            Total Payables: {formatLKR(totalUnpaid)}
          </span>
        </div>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> Add Supplier
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {suppliers.length === 0 && (
          <div className="md:col-span-2 lg:col-span-3 velo-card p-10 text-center text-sm text-[#64748B]">
            No suppliers added yet. Click &ldquo;Add Supplier&rdquo; to track wholesalers, payment terms, GRNs, and unpaid balances.
          </div>
        )}
        {suppliers.map((sup) => (
          <div key={sup.id} className="velo-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">{sup.name}</h3>
                  <div className="text-xs text-[#64748B]">{sup.contactPerson} • {sup.city}</div>
                </div>
              </div>
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0]">
                {sup.paymentTerms}
              </span>
            </div>

            <div className="space-y-1 text-xs text-[#475569]">
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#94A3B8]" /> <span className="tabular-nums">{sup.phone}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#94A3B8]" /> <span>{sup.email}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#EEF2F7]">
              <div>
                <div className="text-[10px] text-[#64748B] uppercase">Total Purchased</div>
                <div className="text-sm font-bold text-[#0F172A] tabular-nums">{formatLKR(sup.totalPurchased)}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-[#64748B] uppercase">Unpaid Balance</div>
                <div className={`text-sm font-bold tabular-nums ${sup.unpaidBalance > 0 ? "text-[#DC2626]" : "text-[#047857]"}`}>
                  {formatLKR(sup.unpaidBalance)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Supplier / Wholesaler">
        <form onSubmit={handleAdd} className="space-y-4">
          <label className="block text-xs font-medium text-[#475569]">
            Company Name *
            <Input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Contact Person *
              <Input required value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Phone *
              <Input required value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1" placeholder="0771234567" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Email
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              City
              <Input value={city} onChange={(e) => setCity(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Payment Terms
              <Input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[#475569]">
            Opening Unpaid Balance (LKR)
            <Input type="number" value={unpaidBalance} onChange={(e) => setUnpaidBalance(Number(e.target.value))} className="mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Supplier</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
