"use client";

import React, { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import {
  Plus,
  Upload,
  DollarSign,
  Scale,
  Archive,
  Search,
  ChevronDown,
  ChevronRight,
  Eye,
  Pencil,
  Trash2,
  Sparkles,
  Check,
  Loader2,
  Minus,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";
import type { Product } from "@/types/oms";

export default function ProductsPage() {
  const {
    products,
    categories,
    uoms,
    addProduct,
    updateProduct,
    updateVariantStock,
    toggleArchiveProduct,
    deleteProduct,
    bulkChangePrices,
    addUom,
    notify,
  } = useOMS();

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "stock" | "price">("name");
  const [variantSort, setVariantSort] = useState<"name" | "stock">("name");
  const [showArchived, setShowArchived] = useState(false);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  // Inline variant stock/price draft values keyed by variantId
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [priceDraftsInline, setPriceDraftsInline] = useState<Record<string, number>>({});
  const [costDraftsInline, setCostDraftsInline] = useState<Record<string, number>>({});
  const [savingVarId, setSavingVarId] = useState<string | null>(null);

  // Modals
  const [addOpen, setAddOpen] = useState(false);
  const [editProd, setEditProd] = useState<Product | null>(null);
  const [priceModalOpen, setPriceModalOpen] = useState(false);
  const [uomModalOpen, setUomModalOpen] = useState(false);
  const [viewProd, setViewProd] = useState<Product | null>(null);
  const [newUomVal, setNewUomVal] = useState("");
  const [priceDrafts, setPriceDrafts] = useState<Record<string, number>>({});

  // Add Product form state
  const [pName, setPName] = useState("");
  const [pCatId, setPCatId] = useState("");
  const [pBrand, setPBrand] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pUom, setPUom] = useState("pcs");
  const [pCost, setPCost] = useState(600);
  const [pPrice, setPPrice] = useState(1200);
  const [pThreshold, setPThreshold] = useState(5);
  const [pTax, setPTax] = useState(false);
  const [pSyncVelo, setPSyncVelo] = useState(true);
  const [variantList, setVariantList] = useState([{ name: "Default", sku: "SKU-001", stock: 20, price: 1200 }]);

  // Edit Product form state
  const [eName, setEName] = useState("");
  const [eCatName, setECatName] = useState("");
  const [eDesc, setEDesc] = useState("");

  const activeProducts = products.filter((p) => !p.archived);
  const allVariants = activeProducts.flatMap((p) => p.variants);
  const outOfStockCount = allVariants.filter((v) => !v.isUnlimitedStock && Math.max(0, v.onHand - v.committed) <= 0).length;
  const lowStockCount = allVariants.filter((v) => {
    if (v.isUnlimitedStock) return false;
    const a = Math.max(0, v.onHand - v.committed);
    return a > 0 && a <= v.lowStockThreshold;
  }).length;

  const filtered = useMemo(() => {
    return products
      .filter((p) => p.archived === showArchived)
      .filter((p) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.variants.some((v) => v.sku.toLowerCase().includes(q) || v.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === "name") return a.name.localeCompare(b.name);
        if (sortBy === "stock") {
          const sa = a.variants.reduce((s, v) => s + Math.max(0, v.onHand - v.committed), 0);
          const sb = b.variants.reduce((s, v) => s + Math.max(0, v.onHand - v.committed), 0);
          return sa - sb;
        }
        return (b.variants[0]?.sellingPrice || 0) - (a.variants[0]?.sellingPrice || 0);
      });
  }, [products, showArchived, search, sortBy]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSaveVariantInline = async (productId: string, variantId: string, fallback: { onHand: number; sellingPrice: number; costPrice: number }) => {
    setSavingVarId(variantId);
    const onHand = stockDrafts[variantId] ?? fallback.onHand;
    const sellingPrice = priceDraftsInline[variantId] ?? fallback.sellingPrice;
    const costPrice = costDraftsInline[variantId] ?? fallback.costPrice;
    await updateVariantStock(productId, variantId, { onHand, sellingPrice, costPrice });
    setSavingVarId(null);
  };

  const handleUploadCatalog = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
      rows.slice(0, 25).forEach((r, idx) => {
        const name = String(r.Name || r.Product || `Imported Item ${idx + 1}`);
        const price = Number(r.Price || r.SellingPrice || 1500);
        const cost = Number(r.Cost || Math.round(price * 0.58));
        addProduct({
          name,
          description: String(r.Description || "Imported via CSV catalog upload"),
          categoryId: categories[0]?.id || "cat-general",
          categoryName: String(r.Category || categories[0]?.name || "General"),
          brand: String(r.Brand || ""),
          uom: "pcs",
          taxEnabled: false,
          syncToVelo: true,
          archived: false,
          variants: [
            {
              id: `var-imp-${Date.now()}-${idx}`,
              sku: String(r.SKU || `IMP-${100 + idx}`),
              name: String(r.Variant || "Default"),
              attributes: {},
              costPrice: cost,
              sellingPrice: price,
              onHand: Number(r.Stock || 10),
              committed: 0,
              incoming: 0,
              lowStockThreshold: 5,
              batches: [],
            },
          ],
        });
      });
      notify(`Imported ${rows.length} products & synced to Velo.ai`);
    } catch {
      notify("Upload a valid CSV/Excel file with Name, SKU, Price, Stock columns");
    }
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cat = categories.find((c) => c.id === pCatId) || categories[0];
    addProduct({
      name: pName,
      description: pDesc,
      categoryId: cat?.id || "cat-general",
      categoryName: cat?.name || "General",
      brand: pBrand,
      uom: pUom,
      taxEnabled: pTax,
      syncToVelo: pSyncVelo,
      archived: false,
      variants: variantList.map((v, idx) => ({
        id: `var-${Date.now()}-${idx}`,
        sku: v.sku || `SKU-${Date.now().toString().slice(-4)}-${idx}`,
        name: v.name || "Standard",
        attributes: { Variant: v.name },
        costPrice: Number(pCost),
        sellingPrice: Number(v.price || pPrice),
        onHand: Number(v.stock || 0),
        committed: 0,
        incoming: 0,
        lowStockThreshold: Number(pThreshold),
        batches: [],
      })),
    });
    setAddOpen(false);
    setPName("");
    setPDesc("");
  };

  const openEditModal = (product: Product) => {
    setEditProd(product);
    setEName(product.name);
    setECatName(product.categoryName);
    setEDesc(product.description);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProd) return;
    updateProduct({
      ...editProd,
      name: eName.trim() || editProd.name,
      categoryName: eCatName.trim() || editProd.categoryName,
      description: eDesc,
    });
    setEditProd(null);
  };

  return (
    <div className="space-y-5">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Upload Catalog
            <input type="file" accept=".csv,.xlsx" onChange={handleUploadCatalog} className="hidden" />
          </label>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const init: Record<string, number> = {};
              activeProducts.forEach((p) => p.variants.forEach((v) => (init[`${p.id}:${v.id}`] = v.sellingPrice)));
              setPriceDrafts(init);
              setPriceModalOpen(true);
            }}
          >
            <DollarSign className="w-3.5 h-3.5" /> Change Price
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setUomModalOpen(true)}>
            <Scale className="w-3.5 h-3.5" /> Add UOM
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setShowArchived((a) => !a)}>
            <Archive className="w-3.5 h-3.5" /> {showArchived ? "Show Active" : "Archive"}
          </Button>
        </div>

        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> Add Product
        </Button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="velo-card p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Total Products</div>
          <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">{products.length}</div>
        </div>
        <div className="velo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Active Variants</span>
            <span className="text-[11px] font-semibold text-[#2563EB]">Two-Way Sync</span>
          </div>
          <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">{allVariants.length}</div>
        </div>
        <div className="velo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Out of Stock</span>
            <span className="text-[11px] font-semibold text-[#DC2626]">Paused in Bot</span>
          </div>
          <div className="mt-2 text-2xl font-bold text-[#DC2626] tabular-nums">{outOfStockCount}</div>
        </div>
        <div className="velo-card p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Low Stock</div>
          <div className="mt-2 text-2xl font-bold text-[#B45309] tabular-nums">{lowStockCount}</div>
        </div>
      </div>

      {/* Search, Sort & Expandable Products Table with Direct Stock/Price Editing */}
      <div className="velo-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name, category, or variant..."
              className="pl-10"
            />
          </div>
          <div className="md:col-span-3">
            <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as "name" | "stock" | "price")}>
              <option value="name">Sort list: Name A → Z</option>
              <option value="stock">Sort list: Stock Low → High</option>
              <option value="price">Sort list: Price High → Low</option>
            </Select>
          </div>
          <div className="md:col-span-3">
            <Select value={variantSort} onChange={(e) => setVariantSort(e.target.value as "name" | "stock")}>
              <option value="name">Sort variants: Name</option>
              <option value="stock">Sort variants: Stock Low → High</option>
            </Select>
          </div>
        </div>

        <div className="divide-y divide-[#EEF2F7]">
          {filtered.map((product) => {
            const expanded = expandedIds.includes(product.id);
            const totalOnHand = product.variants.reduce((s, v) => s + v.onHand, 0);
            const totalAvail = product.variants.reduce((s, v) => s + Math.max(0, v.onHand - v.committed), 0);
            const hasOut = product.variants.some((v) => !v.isUnlimitedStock && Math.max(0, v.onHand - v.committed) <= 0);
            const hasLow = product.variants.some((v) => {
              const a = Math.max(0, v.onHand - v.committed);
              return !v.isUnlimitedStock && a > 0 && a <= v.lowStockThreshold;
            });
            const thumbUrl = product.imageUrl || product.variants.find((v) => v.imageUrl)?.imageUrl;
            const sortedVariants = [...product.variants].sort((a, b) =>
              variantSort === "name" ? a.name.localeCompare(b.name) : a.onHand - b.onHand
            );

            return (
              <div key={product.id} className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      onClick={() => toggleExpand(product.id)}
                      className="p-1.5 rounded-full hover:bg-[#EEF2F7] text-[#64748B] cursor-pointer"
                    >
                      {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={product.name}
                        className="h-11 w-11 rounded-2xl object-cover border border-[#E2E8F0] shrink-0 bg-white"
                      />
                    ) : (
                      <div className="h-11 w-11 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] font-bold text-sm flex items-center justify-center shrink-0">
                        {product.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleExpand(product.id)}
                        className="font-semibold text-sm text-[#0F172A] hover:text-[#2563EB] truncate block text-left cursor-pointer"
                      >
                        {product.name}
                      </button>
                      <div className="text-xs text-[#64748B] flex items-center gap-2 flex-wrap mt-0.5">
                        <span>{product.categoryName}</span>
                        <span>• {product.variants.length} variants</span>
                        <span>• {totalOnHand} on hand ({totalAvail} avail)</span>
                        {product.syncToVelo && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F172A] text-white text-[10px] font-medium">
                            <Sparkles className="w-2.5 h-2.5 text-[#60A5FA]" /> Velo.ai Bot Live
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleExpand(product.id)}
                      className="px-3 py-1 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold cursor-pointer"
                    >
                      {expanded ? "Hide Stock" : "Edit Stock"}
                    </button>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-xs font-medium border",
                        totalAvail <= 0
                          ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                          : hasOut || hasLow
                            ? "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                            : "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]"
                      )}
                    >
                      {totalAvail <= 0 ? "Out of Stock" : hasOut ? "Some OOS" : hasLow ? "Low Stock" : "In Stock"}
                    </span>
                    <button onClick={() => openEditModal(product)} className="p-1.5 rounded-full hover:bg-[#EEF2F7] text-[#475569] cursor-pointer" title="Edit Product">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => setViewProd(product)} className="p-1.5 rounded-full hover:bg-[#EEF2F7] text-[#475569] cursor-pointer" title="View Details">
                      <Eye className="w-4 h-4" />
                    </button>
                    <button onClick={() => toggleArchiveProduct(product.id)} className="p-1.5 rounded-full hover:bg-[#EEF2F7] text-[#475569] cursor-pointer" title="Archive / Restore">
                      <Archive className="w-4 h-4" />
                    </button>
                    <button onClick={() => deleteProduct(product.id)} className="p-1.5 rounded-full hover:bg-[#FEF2F2] text-[#DC2626] cursor-pointer" title="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Expandable Live Variant Stock & Price Editor (syncs straight to Velo.ai Chatbot!) */}
                {expanded && (
                  <div className="mt-3 ml-0 sm:ml-10 overflow-x-auto bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3">
                    <div className="flex items-center justify-between px-2 pb-2 text-[11px] text-[#475569]">
                      <span>Edit stock or price below and click <strong>Sync</strong> to update your Velo.ai WhatsApp Chatbot immediately.</span>
                      <span className="text-[#2563EB] font-semibold">0 stock = Auto-hidden in Bot</span>
                    </div>
                    <table className="w-full text-left text-xs min-w-[780px]">
                      <thead className="text-[#64748B] uppercase border-b border-[#E2E8F0]">
                        <tr>
                          <th className="py-2 px-2">Variant</th>
                          <th className="py-2 px-2 text-right">Cost (COGS)</th>
                          <th className="py-2 px-2 text-right">Selling Price</th>
                          <th className="py-2 px-2 text-center">Live Stock (On Hand)</th>
                          <th className="py-2 px-2 text-right">Committed</th>
                          <th className="py-2 px-2 text-right">Available</th>
                          <th className="py-2 px-2 text-right">Sync to Velo.ai</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F7]">
                        {sortedVariants.map((v) => {
                          const draftStock = stockDrafts[v.id] ?? v.onHand;
                          const draftPrice = priceDraftsInline[v.id] ?? v.sellingPrice;
                          const draftCost = costDraftsInline[v.id] ?? v.costPrice;
                          const avail = Math.max(0, draftStock - v.committed);
                          const dirty =
                            draftStock !== v.onHand ||
                            draftPrice !== v.sellingPrice ||
                            draftCost !== v.costPrice;
                          const busy = savingVarId === v.id;

                          return (
                            <tr key={v.id} className={cn(dirty && "bg-[#EFF6FF]/60")}>
                              <td className="py-2.5 px-2">
                                <div className="flex items-center gap-2.5">
                                  {v.imageUrl ? (
                                    <img src={v.imageUrl} alt={v.name} className="h-8 w-8 rounded-lg object-cover border border-[#E2E8F0]" />
                                  ) : (
                                    <div className="h-8 w-8 rounded-lg bg-white border border-[#E2E8F0] text-[11px] font-bold text-[#475569] flex items-center justify-center">
                                      {v.name.slice(0, 2)}
                                    </div>
                                  )}
                                  <div>
                                    <div className="font-semibold text-[#0F172A]">{v.name}</div>
                                    <div className="font-mono text-[10px] text-[#64748B]">{v.sku}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  value={draftCost}
                                  onChange={(e) =>
                                    setCostDraftsInline((d) => ({ ...d, [v.id]: Math.max(0, Number(e.target.value)) }))
                                  }
                                  className="w-24 rounded-lg bg-white border border-[#CBD5E1] px-2 py-1 text-right text-xs tabular-nums"
                                />
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  value={draftPrice}
                                  onChange={(e) =>
                                    setPriceDraftsInline((d) => ({ ...d, [v.id]: Math.max(0, Number(e.target.value)) }))
                                  }
                                  className="w-24 rounded-lg bg-white border border-[#CBD5E1] px-2 py-1 text-right text-xs font-semibold tabular-nums"
                                />
                              </td>
                              <td className="py-2.5 px-2">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStockDrafts((d) => ({ ...d, [v.id]: Math.max(0, draftStock - 1) }))
                                    }
                                    className="h-7 w-7 rounded-lg bg-white border border-[#CBD5E1] hover:bg-[#EEF2F7] flex items-center justify-center cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <input
                                    type="number"
                                    min={0}
                                    value={draftStock}
                                    onChange={(e) =>
                                      setStockDrafts((d) => ({ ...d, [v.id]: Math.max(0, Math.trunc(Number(e.target.value))) }))
                                    }
                                    className="w-16 rounded-lg bg-white border border-[#CBD5E1] px-2 py-1 text-center text-xs font-bold tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStockDrafts((d) => ({ ...d, [v.id]: draftStock + 1 }))
                                    }
                                    className="h-7 w-7 rounded-lg bg-white border border-[#CBD5E1] hover:bg-[#EEF2F7] flex items-center justify-center cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-[#B45309] font-medium">{v.committed}</td>
                              <td className={cn("py-2.5 px-2 text-right tabular-nums font-bold", avail <= 0 ? "text-[#DC2626]" : "text-[#047857]")}>
                                {avail}
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <button
                                  type="button"
                                  disabled={busy || !dirty}
                                  onClick={() => void handleSaveVariantInline(product.id, v.id, v)}
                                  className={cn(
                                    "inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed",
                                    dirty
                                      ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                                      : "bg-[#EEF2F7] text-[#94A3B8]"
                                  )}
                                >
                                  {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                  {dirty ? "Sync" : "Synced"}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-[#64748B]">
              No products found. Sign in with your Velo.ai account or click <strong>+ Add Product</strong>.
            </div>
          )}
        </div>
      </div>

      {/* Add Product Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Product" subtitle="Creates directly in Velo.ai WhatsApp Storefront & OMS" maxWidth="max-w-2xl">
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Product Name *
              <Input required value={pName} onChange={(e) => setPName(e.target.value)} className="mt-1" placeholder="e.g. Fridge Top Cover" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Category
              <Select value={pCatId} onChange={(e) => setPCatId(e.target.value)} className="mt-1">
                <option value="">General</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Brand
              <Input value={pBrand} onChange={(e) => setPBrand(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Unit of Measure (UOM)
              <Select value={pUom} onChange={(e) => setPUom(e.target.value)} className="mt-1">
                {uoms.map((u) => <option key={u} value={u}>{u}</option>)}
              </Select>
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Low Stock Alert
              <Input type="number" value={pThreshold} onChange={(e) => setPThreshold(Number(e.target.value))} className="mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[#475569]">
            Description (used by Velo.ai chatbot)
            <textarea
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Base Cost Price (LKR)
              <Input type="number" value={pCost} onChange={(e) => setPCost(Number(e.target.value))} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Base Selling Price (LKR)
              <Input type="number" value={pPrice} onChange={(e) => setPPrice(Number(e.target.value))} className="mt-1" />
            </label>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0F172A]">Variants (Design / Size / Stock)</span>
              <button
                type="button"
                onClick={() => setVariantList((v) => [...v, { name: `Option ${v.length + 1}`, sku: `SKU-${v.length + 1}`, stock: 10, price: pPrice }])}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                + Add Variant
              </button>
            </div>
            {variantList.map((v, i) => (
              <div key={i} className="grid grid-cols-4 gap-2">
                <Input value={v.name} onChange={(e) => setVariantList((list) => list.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))} placeholder="Label (e.g. A, B)" className="bg-white" />
                <Input value={v.sku} onChange={(e) => setVariantList((list) => list.map((x, idx) => (idx === i ? { ...x, sku: e.target.value } : x)))} placeholder="SKU" className="bg-white" />
                <Input type="number" value={v.price} onChange={(e) => setVariantList((list) => list.map((x, idx) => (idx === i ? { ...x, price: Number(e.target.value) } : x)))} placeholder="Price" className="bg-white" />
                <Input type="number" value={v.stock} onChange={(e) => setVariantList((list) => list.map((x, idx) => (idx === i ? { ...x, stock: Number(e.target.value) } : x)))} placeholder="Stock Qty" className="bg-white" />
              </div>
            ))}
          </div>

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={pSyncVelo} onChange={(e) => setPSyncVelo(e.target.checked)} className="accent-[#2563EB]" />
              Sync live to Velo.ai Chatbot
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={pTax} onChange={(e) => setPTax(e.target.checked)} className="accent-[#2563EB]" />
              VAT / Tax Applicable
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF2F7]">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save &amp; Sync Product</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Product Modal */}
      <Modal open={Boolean(editProd)} onClose={() => setEditProd(null)} title="Edit Product Details" subtitle="Updates both Velo OMS and your Velo.ai WhatsApp Chatbot">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <label className="block text-xs font-medium text-[#475569]">
            Product Name *
            <Input required value={eName} onChange={(e) => setEName(e.target.value)} className="mt-1" />
          </label>
          <label className="block text-xs font-medium text-[#475569]">
            Category
            <Input value={eCatName} onChange={(e) => setECatName(e.target.value)} className="mt-1" />
          </label>
          <label className="block text-xs font-medium text-[#475569]">
            Description
            <textarea
              value={eDesc}
              onChange={(e) => setEDesc(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#EEF2F7]">
            <Button type="button" variant="secondary" onClick={() => setEditProd(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Save &amp; Sync</Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Price Editor Modal */}
      <Modal open={priceModalOpen} onClose={() => setPriceModalOpen(false)} title="Bulk Change Selling Prices" subtitle="Update LKR selling prices across variants and sync straight to Velo.ai">
        <div className="space-y-3 max-h-96 overflow-y-auto">
          {activeProducts.flatMap((p) =>
            p.variants.map((v) => {
              const key = `${p.id}:${v.id}`;
              return (
                <div key={key} className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{p.name}</div>
                    <div className="text-[11px] text-[#64748B]">{v.name} ({v.sku})</div>
                  </div>
                  <Input
                    type="number"
                    value={priceDrafts[key] ?? v.sellingPrice}
                    onChange={(e) => setPriceDrafts((d) => ({ ...d, [key]: Number(e.target.value) }))}
                    className="w-32 bg-white text-right tabular-nums"
                  />
                </div>
              );
            })
          )}
        </div>
        <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-[#EEF2F7]">
          <Button variant="secondary" onClick={() => setPriceModalOpen(false)}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              const updates = Object.entries(priceDrafts).map(([k, sellingPrice]) => {
                const [productId, variantId] = k.split(":");
                return { productId, variantId, sellingPrice };
              });
              bulkChangePrices(updates);
              setPriceModalOpen(false);
            }}
          >
            Apply &amp; Sync to Velo.ai
          </Button>
        </div>
      </Modal>

      {/* Add UOM Modal */}
      <Modal open={uomModalOpen} onClose={() => setUomModalOpen(false)} title="Units of Measure (UOM)" subtitle="Existing units: pcs, kg, g, ml, box, pack">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {uoms.map((u) => (
              <span key={u} className="px-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-medium">
                {u}
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <Input value={newUomVal} onChange={(e) => setNewUomVal(e.target.value)} placeholder="e.g. bottle, carton, set..." />
            <Button
              variant="primary"
              onClick={() => {
                addUom(newUomVal);
                setNewUomVal("");
              }}
            >
              Add UOM
            </Button>
          </div>
        </div>
      </Modal>

      {/* View Product Modal */}
      <Modal open={Boolean(viewProd)} onClose={() => setViewProd(null)} title={viewProd?.name || ""} subtitle={viewProd?.categoryName}>
        {viewProd && (
          <div className="space-y-3 text-xs">
            <p className="text-[#475569] leading-relaxed whitespace-pre-wrap">{viewProd.description || "No description provided."}</p>
            <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div>Category: <strong>{viewProd.categoryName}</strong></div>
              <div>Variants: <strong>{viewProd.variants.length}</strong></div>
              <div>Velo.ai Sync: <strong>{viewProd.syncToVelo ? "Live Bi-Directional" : "Off"}</strong></div>
              <div>Total On Hand: <strong>{viewProd.variants.reduce((s, v) => s + v.onHand, 0)} {viewProd.uom}</strong></div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
