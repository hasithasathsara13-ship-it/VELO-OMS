"use client";

import React, { useState } from "react";
import { Search, Plus, MessageCircle, AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, normalizeSLPhone } from "@/lib/format";
import { Button, Input, Modal } from "@/components/ui/primitives";

export default function CustomersPage() {
  const { customers, addCustomer, notify } = useOMS();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Colombo");
  const [notes, setNotes] = useState("");

  const filtered = customers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.city.toLowerCase().includes(q)
    );
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    addCustomer({
      name,
      phone: normalizeSLPhone(phone),
      email,
      address,
      city,
      district: city,
      notes,
      syncedWithVelo: true,
    });
    setOpen(false);
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNotes("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, +94 phone, city..." className="pl-10 bg-white" />
        </div>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> Add Customer
        </Button>
      </div>

      <div className="velo-card p-5 overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[940px]">
          <thead>
            <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase">
              <th className="py-3 px-3">Customer</th>
              <th className="py-3 px-3">Phone (+94)</th>
              <th className="py-3 px-3">City / Address</th>
              <th className="py-3 px-3 text-right">Orders</th>
              <th className="py-3 px-3 text-right">Total Spent</th>
              <th className="py-3 px-3">COD Delivery vs RTO</th>
              <th className="py-3 px-3">Notes</th>
              <th className="py-3 px-3 text-right">Velo.ai</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.map((c) => {
              const rtoRate = c.totalOrders > 0 ? Math.round((c.returnedOrders / c.totalOrders) * 100) : 0;
              const highRisk = rtoRate >= 35;
              return (
                <tr key={c.id} className={cn("hover:bg-[#F8FAFC]", highRisk && "bg-[#FEF2F2]")}>
                  <td className="py-3.5 px-3">
                    <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                      {c.name}
                      {c.syncedWithVelo && (
                        <span title="Synced with Velo.ai">
                          <Sparkles className="w-3 h-3 text-[#2563EB]" />
                        </span>
                      )}
                    </div>
                    {c.email && <div className="text-xs text-[#64748B]">{c.email}</div>}
                  </td>
                  <td className="py-3.5 px-3 font-mono text-xs tabular-nums">{c.phone}</td>
                  <td className="py-3.5 px-3 text-xs">
                    <div className="font-medium text-[#0F172A]">{c.city}, {c.district}</div>
                    <div className="text-[#64748B] truncate max-w-[200px]">{c.address}</div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-semibold tabular-nums">{c.totalOrders}</td>
                  <td className="py-3.5 px-3 text-right font-semibold tabular-nums">{formatLKR(c.totalSpent)}</td>
                  <td className="py-3.5 px-3">
                    {highRisk ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
                        <AlertTriangle className="w-3 h-3" /> High RTO ({rtoRate}%)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
                        <CheckCircle2 className="w-3 h-3" /> {100 - rtoRate}% Delivered
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-xs text-[#64748B] max-w-[200px] truncate">{c.notes || "—"}</td>
                  <td className="py-3.5 px-3 text-right">
                    <button
                      onClick={() => notify(`Opened Velo.ai WhatsApp chat for ${c.name} (${c.phone})`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-medium cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#34D399]" />
                      Message on Velo.ai
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Customer" subtitle="Auto-normalizes 07X Sri Lankan phone numbers to +947X & deduplicates with Velo.ai">
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Full Name *
              <Input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Phone *
              <Input required value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1" placeholder="0771234567" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Email
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              City *
              <Input required value={city} onChange={(e) => setCity(e.target.value)} className="mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[#475569]">
            Delivery Address *
            <Input required value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1" />
          </label>
          <label className="block text-xs font-medium text-[#475569]">
            Notes
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Customer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
