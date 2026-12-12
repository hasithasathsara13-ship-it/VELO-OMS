"use client";

import React, { useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Download,
  Printer,
  Search,
  SlidersHorizontal,
  Eye,
  Pencil,
  Trash2,
  Copy,
  Flag,
  Sparkles,
  ChevronDown,
  X,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDate, normalizeSLPhone, todaySLISO } from "@/lib/format";
import { Button, Input, Modal, PaymentPill, Select, StatusPill } from "@/components/ui/primitives";
import { downloadExcelSheet } from "@/lib/excel";
import { downloadPackingListPDF, openOrderPDF } from "@/lib/pdf-documents";
import type { Order, OrderStatus, PaymentStatus } from "@/types/oms";

const ALL_STATUSES: OrderStatus[] = [
  "New",
  "In Progress",
  "Shipped",
  "Out for Delivery",
  "Follow-up Needed",
  "Delivered",
  "Canceled",
  "Return Marked",
  "Return Received",
];

function OrdersContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") || "ALL";

  const {
    orders,
    products,
    couriers,
    organization,
    activeBranchId,
    addOrder,
    updateOrderStatus,
    updateOrderPaymentStatus,
    updateOrderTracking,
    deleteOrder,
    bulkUpdateOrderStatus,
    bulkAssignCourier,
    notify,
  } = useOMS();

  const [customerSearch, setCustomerSearch] = useState("");
  const [orderNumSearch, setOrderNumSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
  const [deliveryDateFilter, setDeliveryDateFilter] = useState("");
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [cityFilter, setCityFilter] = useState("");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [viewOrder, setViewOrder] = useState<Order | null>(null);
  const [editOrder, setEditOrder] = useState<Order | null>(null);

  // Add Order form state
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newCity, setNewCity] = useState("Colombo");
  const [newVariantId, setNewVariantId] = useState(products[0]?.variants[0]?.id || "");
  const [newQty, setNewQty] = useState(1);
  const [newCourier, setNewCourier] = useState("Domex");
  const [newDeliveryFee, setNewDeliveryFee] = useState(350);
  const [newPaymentMethod, setNewPaymentMethod] = useState<"COD" | "Bank Transfer" | "Card" | "Cash">("COD");
  const [newPriority, setNewPriority] = useState(false);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.isDraft) return false;
      if (activeBranchId !== "all" && o.branchId !== activeBranchId) return false;
      if (customerSearch.trim()) {
        const q = customerSearch.toLowerCase();
        const match =
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q) ||
          o.trackingNo.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (orderNumSearch.trim() && !o.orderNumber.toLowerCase().includes(orderNumSearch.replace("#", "").toLowerCase())) {
        return false;
      }
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (deliveryDateFilter && o.deliveryDate !== deliveryDateFilter) return false;
      if (paymentFilter !== "ALL" && o.paymentStatus !== paymentFilter) return false;
      if (sourceFilter !== "ALL" && o.source !== sourceFilter) return false;
      if (priorityOnly && !o.priority) return false;
      if (cityFilter.trim() && !o.city.toLowerCase().includes(cityFilter.toLowerCase())) return false;
      return true;
    });
  }, [
    orders,
    activeBranchId,
    customerSearch,
    orderNumSearch,
    statusFilter,
    deliveryDateFilter,
    paymentFilter,
    sourceFilter,
    priorityOnly,
    cityFilter,
  ]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredOrders.length) setSelectedIds([]);
    else setSelectedIds(filteredOrders.map((o) => o.id));
  };

  const handleExportExcel = () => {
    downloadExcelSheet(
      `Velo-OMS-Orders-${todaySLISO()}`,
      "Orders",
      filteredOrders.map((o) => ({
        "Order #": `#${o.orderNumber}`,
        "Order Date": formatSLDate(o.orderDate),
        "Delivery Date": formatSLDate(o.deliveryDate),
        Customer: o.customerName,
        Phone: o.customerPhone,
        City: o.city,
        Items: o.items.reduce((s, i) => s + i.quantity, 0),
        "Total (LKR)": o.total,
        Payment: o.paymentStatus,
        Method: o.paymentMethod,
        Courier: o.courierPartner,
        "Tracking No": o.trackingNo,
        Status: o.status,
        Source: o.source,
        Handler: o.handler,
      }))
    );
    notify("Order Report (.xlsx) downloaded");
  };

  const handlePackingList = async () => {
    const target = selectedIds.length > 0 ? filteredOrders.filter((o) => selectedIds.includes(o.id)) : filteredOrders;
    await downloadPackingListPDF(target, organization);
    notify(`Generated Packing List PDF for ${target.length} orders`);
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find((p) => p.variants.some((v) => v.id === newVariantId)) || products[0];
    const variant = product.variants.find((v) => v.id === newVariantId) || product.variants[0];
    const subtotal = variant.sellingPrice * newQty;
    const total = subtotal + Number(newDeliveryFee);

    addOrder({
      branchId: activeBranchId === "all" ? "br-main" : activeBranchId,
      customerId: `cust-${Date.now()}`,
      customerName: newCustomerName,
      customerPhone: normalizeSLPhone(newCustomerPhone),
      deliveryAddress: newAddress,
      city: newCity,
      district: newCity,
      orderDate: new Date().toISOString(),
      deliveryDate: todaySLISO(),
      subtotal,
      deliveryFee: Number(newDeliveryFee),
      discount: 0,
      total,
      productCost: variant.costPrice * newQty,
      paymentStatus: newPaymentMethod === "COD" ? "Pending" : "Paid",
      paidAmount: newPaymentMethod === "COD" ? 0 : total,
      paymentMethod: newPaymentMethod,
      status: "New",
      source: "Manual",
      priority: newPriority,
      isDraft: false,
      handler: "Nizam",
      courierPartner: newCourier,
      trackingNo: "",
      contactAttempts: 0,
      comments: [],
      items: [
        {
          id: `oi-${Date.now()}`,
          productId: product.id,
          variantId: variant.id,
          sku: variant.sku,
          productName: product.name,
          variantName: variant.name,
          quantity: newQty,
          unitPrice: variant.sellingPrice,
          unitCost: variant.costPrice,
          total: subtotal,
        },
      ],
    });
    setAddModalOpen(false);
    setNewCustomerName("");
    setNewCustomerPhone("");
    setNewAddress("");
  };

  return (
    <div className="space-y-5">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {["ALL", "New", "In Progress", "Shipped", "Delivered", "Return Marked"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer",
                statusFilter === st
                  ? "bg-[#0F172A] text-white"
                  : "bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC]"
              )}
            >
              {st === "ALL" ? `All Orders (${orders.filter((o) => !o.isDraft).length})` : st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Button variant="secondary" size="sm" onClick={() => setMoreActionsOpen((o) => !o)}>
              More actions <ChevronDown className="w-3.5 h-3.5" />
            </Button>
            {moreActionsOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl p-2 z-30 space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-semibold text-[#94A3B8] uppercase">
                  Bulk ({selectedIds.length} selected)
                </div>
                <button
                  disabled={selectedIds.length === 0}
                  onClick={() => {
                    bulkUpdateOrderStatus(selectedIds, "In Progress");
                    setMoreActionsOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl text-xs hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                >
                  Mark In Progress
                </button>
                <button
                  disabled={selectedIds.length === 0}
                  onClick={() => {
                    bulkUpdateOrderStatus(selectedIds, "Shipped");
                    setMoreActionsOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl text-xs hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                >
                  Mark Shipped + Notify Velo.ai
                </button>
                <button
                  disabled={selectedIds.length === 0}
                  onClick={() => {
                    bulkAssignCourier(selectedIds, "Domex");
                    setMoreActionsOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl text-xs hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                >
                  Assign Courier: Domex
                </button>
                <button
                  disabled={selectedIds.length === 0}
                  onClick={() => {
                    selectedIds.forEach((id) => deleteOrder(id));
                    setSelectedIds([]);
                    setMoreActionsOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl text-xs text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-40 cursor-pointer"
                >
                  Bulk Delete Selected
                </button>
              </div>
            )}
          </div>

          <Button variant="secondary" size="sm" onClick={() => void handlePackingList()}>
            <Printer className="w-3.5 h-3.5" /> Packing List
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportExcel}>
            <Download className="w-3.5 h-3.5" /> Order Report
          </Button>
          <Button variant="primary" size="sm" onClick={() => setAddModalOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Add Order
          </Button>
        </div>
      </div>

      {/* Main Orders White Card */}
      <div className="velo-card p-5 space-y-4">
        {/* Filter Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search by customer name, phone, tracking..."
              className="pl-10"
            />
          </div>
          <div className="md:col-span-2">
            <Input
              value={orderNumSearch}
              onChange={(e) => setOrderNumSearch(e.target.value)}
              placeholder="Order number..."
            />
          </div>
          <div className="md:col-span-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Order Statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-2">
            <Input
              type="date"
              value={deliveryDateFilter}
              onChange={(e) => setDeliveryDateFilter(e.target.value)}
              title="Delivery Date"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => setMoreFiltersOpen((o) => !o)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> More filters
            </Button>
          </div>
        </div>

        {/* Collapsible More Filters Drawer */}
        {moreFiltersOpen && (
          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <label className="text-xs text-[#64748B]">
              Payment Status
              <Select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className="mt-1 bg-white">
                <option value="ALL">All Payments</option>
                <option value="Pending">Pending</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
              </Select>
            </label>
            <label className="text-xs text-[#64748B]">
              Order Source
              <Select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="mt-1 bg-white">
                <option value="ALL">All Sources</option>
                <option value="Velo AI">Velo AI (WhatsApp)</option>
                <option value="Manual">Manual</option>
                <option value="Phone">Phone</option>
              </Select>
            </label>
            <label className="text-xs text-[#64748B]">
              City
              <Input
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                placeholder="e.g. Colombo, Galle..."
                className="mt-1 bg-white"
              />
            </label>
            <div className="flex items-center justify-between gap-2 pb-1">
              <label className="flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={priorityOnly}
                  onChange={(e) => setPriorityOnly(e.target.checked)}
                  className="accent-[#2563EB] rounded"
                />
                Priority only
              </label>
              <button
                onClick={() => {
                  setPaymentFilter("ALL");
                  setSourceFilter("ALL");
                  setCityFilter("");
                  setPriorityOnly(false);
                  setDeliveryDateFilter("");
                }}
                className="text-xs text-[#2563EB] hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1060px]">
            <thead>
              <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider">
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={filteredOrders.length > 0 && selectedIds.length === filteredOrders.length}
                    onChange={toggleSelectAll}
                    className="accent-[#0F172A]"
                  />
                </th>
                <th className="py-3 px-3">Order Number</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Delivery Date</th>
                <th className="py-3 px-3">Total</th>
                <th className="py-3 px-3">Payment</th>
                <th className="py-3 px-3">Handler</th>
                <th className="py-3 px-3">Tracking No.</th>
                <th className="py-3 px-3">Items</th>
                <th className="py-3 px-3">Order Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {filteredOrders.map((order) => {
                const selected = selectedIds.includes(order.id);
                const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);
                return (
                  <tr
                    key={order.id}
                    className={cn(
                      "transition-colors",
                      selected ? "bg-[#EFF6FF]" : "hover:bg-[#F8FAFC]"
                    )}
                  >
                    <td className="py-3.5 px-3">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelect(order.id)}
                        className="accent-[#0F172A]"
                      />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                        <span># {order.orderNumber}</span>
                        {order.priority && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEF2F2] text-[#DC2626]">
                            <Flag className="w-2.5 h-2.5" /> Priority
                          </span>
                        )}
                      </div>
                      {order.source === "Velo AI" && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#2563EB] mt-0.5">
                          <Sparkles className="w-2.5 h-2.5" /> Velo AI
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-[#0F172A]">{order.customerName}</div>
                      <div className="text-xs text-[#64748B] tabular-nums">{order.customerPhone}</div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#475569] tabular-nums">
                      {formatSLDate(order.deliveryDate)}
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-[#0F172A] tabular-nums">
                      {formatLKR(order.total)}
                    </td>
                    <td className="py-3.5 px-3">
                      <PaymentPill status={order.paymentStatus} />
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#475569]">{order.handler}</td>
                    <td className="py-3.5 px-3">
                      <div className="text-xs font-medium text-[#0F172A]">{order.trackingNo || "—"}</div>
                      <div className="text-[11px] text-[#64748B]">{order.courierPartner}</div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#475569]">{itemCount} items</td>
                    <td className="py-3.5 px-3">
                      <select
                        value={order.status}
                        onChange={(e) => updateOrderStatus(order.id, e.target.value as OrderStatus)}
                        className="text-xs font-medium rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 cursor-pointer focus:outline-none focus:border-[#2563EB]"
                      >
                        {ALL_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setViewOrder(order)}
                          className="p-1.5 rounded-full hover:bg-[#EEF2F7] text-[#475569] cursor-pointer"
                          title="View Order"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setEditOrder(order)}
                          className="p-1.5 rounded-full hover:bg-[#EEF2F7] text-[#475569] cursor-pointer"
                          title="Edit Order"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            navigator.clipboard?.writeText(
                              `Order #${order.orderNumber} • Tracking: ${order.trackingNo || "Pending"} • Total: ${formatLKR(order.total)}`
                            );
                            notify(`Copied tracking & invoice info for #${order.orderNumber}`);
                          }}
                          className="p-1.5 rounded-full hover:bg-[#EEF2F7] text-[#475569] cursor-pointer"
                          title="Copy Tracking / Invoice Link"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteOrder(order.id)}
                          className="p-1.5 rounded-full hover:bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                          title="Delete Order"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-sm text-[#64748B]">
                    No orders match your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Order Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Create New Order"
        subtitle="Automatically reserves Committed stock and syncs customer by +94 phone"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Customer Name *
              <Input required value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} className="mt-1" placeholder="e.g. Kasun Perera" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Phone (auto-normalizes 07X → +947X) *
              <Input required value={newCustomerPhone} onChange={(e) => setNewCustomerPhone(e.target.value)} className="mt-1" placeholder="077 123 4567" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 text-xs font-medium text-[#475569]">
              Delivery Address *
              <Input required value={newAddress} onChange={(e) => setNewAddress(e.target.value)} className="mt-1" placeholder="No. 14, High Level Road, Maharagama" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              City *
              <Input required value={newCity} onChange={(e) => setNewCity(e.target.value)} className="mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 text-xs font-medium text-[#475569]">
              Product Variant
              <Select value={newVariantId} onChange={(e) => setNewVariantId(e.target.value)} className="mt-1">
                {products.flatMap((p) =>
                  p.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {p.name} — {v.name} ({formatLKR(v.sellingPrice)} • {Math.max(0, v.onHand - v.committed)} avail)
                    </option>
                  ))
                )}
              </Select>
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Quantity
              <Input type="number" min={1} value={newQty} onChange={(e) => setNewQty(Number(e.target.value))} className="mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Courier Partner
              <Select value={newCourier} onChange={(e) => setNewCourier(e.target.value)} className="mt-1">
                {couriers.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Delivery Fee (LKR)
              <Input type="number" value={newDeliveryFee} onChange={(e) => setNewDeliveryFee(Number(e.target.value))} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Payment Method
              <Select value={newPaymentMethod} onChange={(e) => setNewPaymentMethod(e.target.value as "COD" | "Bank Transfer" | "Card" | "Cash")} className="mt-1">
                <option value="COD">COD (Cash on Delivery)</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Card">Card</option>
                <option value="Cash">Cash</option>
              </Select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
            <input type="checkbox" checked={newPriority} onChange={(e) => setNewPriority(e.target.checked)} className="accent-[#2563EB]" />
            Mark as Priority Dispatch
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF2F7]">
            <Button type="button" variant="secondary" onClick={() => setAddModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Order</Button>
          </div>
        </form>
      </Modal>

      {/* View Order Modal */}
      <Modal
        open={Boolean(viewOrder)}
        onClose={() => setViewOrder(null)}
        title={viewOrder ? `Order #${viewOrder.orderNumber}` : ""}
        subtitle={viewOrder ? `${viewOrder.customerName} • ${viewOrder.customerPhone}` : ""}
      >
        {viewOrder && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <StatusPill status={viewOrder.status} />
                <PaymentPill status={viewOrder.paymentStatus} />
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => void openOrderPDF(viewOrder, organization, "invoice")}>
                  Invoice PDF
                </Button>
                <Button size="sm" variant="brand" onClick={() => void openOrderPDF(viewOrder, organization, "waybill")}>
                  4x6 Waybill Slip
                </Button>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1.5">
              <div><span className="text-[#64748B]">Address:</span> {viewOrder.deliveryAddress}, {viewOrder.city}</div>
              <div><span className="text-[#64748B]">Courier:</span> {viewOrder.courierPartner} • Tracking: <strong>{viewOrder.trackingNo || "Not assigned"}</strong></div>
              <div><span className="text-[#64748B]">Channel:</span> {viewOrder.source} • Handler: {viewOrder.handler}</div>
            </div>
            <div className="space-y-2">
              {viewOrder.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3 rounded-xl border border-[#E2E8F0] text-sm">
                  <div>
                    <div className="font-medium">{item.productName}</div>
                    <div className="text-xs text-[#64748B]">{item.variantName} • SKU {item.sku} × {item.quantity}</div>
                  </div>
                  <div className="font-semibold tabular-nums">{formatLKR(item.total)}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-between items-center pt-3 border-t border-[#EEF2F7] text-base font-bold">
              <span>Order Total</span>
              <span className="tabular-nums">{formatLKR(viewOrder.total)}</span>
            </div>
          </div>
        )}
      </Modal>

      {/* Quick Edit Tracking & Payment Modal */}
      <Modal
        open={Boolean(editOrder)}
        onClose={() => setEditOrder(null)}
        title={editOrder ? `Edit Order #${editOrder.orderNumber}` : ""}
        subtitle="Update courier tracking or COD payment status"
      >
        {editOrder && (
          <div className="space-y-4">
            <label className="block text-xs font-medium text-[#475569]">
              Courier Partner
              <Select
                defaultValue={editOrder.courierPartner}
                id="edit-courier"
                className="mt-1"
              >
                {couriers.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </Select>
            </label>
            <label className="block text-xs font-medium text-[#475569]">
              Tracking Number
              <Input defaultValue={editOrder.trackingNo} id="edit-tracking" className="mt-1" placeholder="e.g. DMX884120" />
            </label>
            <label className="block text-xs font-medium text-[#475569]">
              Payment Status
              <Select defaultValue={editOrder.paymentStatus} id="edit-payment" className="mt-1">
                <option value="Pending">Pending</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Refunded">Refunded</option>
              </Select>
            </label>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF2F7]">
              <Button variant="secondary" onClick={() => setEditOrder(null)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  const courier = (document.getElementById("edit-courier") as HTMLSelectElement).value;
                  const tracking = (document.getElementById("edit-tracking") as HTMLInputElement).value;
                  const pay = (document.getElementById("edit-payment") as HTMLSelectElement).value as PaymentStatus;
                  updateOrderTracking(editOrder.id, courier, tracking);
                  updateOrderPaymentStatus(editOrder.id, pay);
                  setEditOrder(null);
                }}
              >
                Save Changes
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="velo-card p-8 text-sm text-[#64748B]">Loading orders...</div>}>
      <OrdersContent />
    </Suspense>
  );
}
