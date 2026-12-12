"use client";

import React, { useState } from "react";
import { Plus, Tags } from "lucide-react";
import { useOMS } from "@/lib/store";
import { Button, Input, Modal } from "@/components/ui/primitives";

export default function CategoriesPage() {
  const { categories, products, addCategory } = useOMS();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    addCategory({
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      description: desc,
    });
    setName("");
    setDesc("");
    setOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <p className="text-sm text-[#64748B]">Organize catalog categories synced with Velo.ai WhatsApp Storefront</p>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> Add Category
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const liveCount = products.filter((p) => p.categoryId === cat.id).length;
          return (
            <div key={cat.id} className="velo-card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="h-9 w-9 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
                  <Tags className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0]">
                  {liveCount || cat.productCount} products
                </span>
              </div>
              <h3 className="text-base font-semibold text-[#0F172A] pt-1">{cat.name}</h3>
              <p className="text-xs text-[#64748B]">{cat.description}</p>
              <div className="text-[11px] font-mono text-[#94A3B8]">/{cat.slug}</div>
            </div>
          );
        })}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Category">
        <form onSubmit={handleAdd} className="space-y-4">
          <label className="block text-xs font-medium text-[#475569]">
            Category Name *
            <Input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1" placeholder="e.g. Fashion & Apparel" />
          </label>
          <label className="block text-xs font-medium text-[#475569]">
            Description
            <Input value={desc} onChange={(e) => setDesc(e.target.value)} className="mt-1" placeholder="Short description for Velo.ai catalog" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Category</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
