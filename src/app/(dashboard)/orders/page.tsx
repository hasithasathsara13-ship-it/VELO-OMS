"use client";

import React, { useState, useMemo, Suspense } from "react";
import Link from "next/link";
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
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDate, normalizeSLPhone, todaySLISO } from "@/lib/format";
import {
  ALL_VELO_ORDER_STATUSES,
  getCourierTrackingUrl,
  resolveOrderCourierCost,
} from "@/lib/velo-live/order-status";
import { Button, Input, Modal, PaymentPill, Select, StatusPill } from "@/components/ui/primitives";
import { downloadExcelSheet } from "@/lib/excel";
import { downloadPackingListPDF } from "@/lib/pdf-documents";
import type { Order, OrderStatus, PaymentStatus } from "@/types/oms";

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
    syncLiveCouriers,
    refreshLiveVeloData,
    notify,
  } = useOMS();

  const [customerSearch, setCustomerSearch] = useState("");
  const [orderNumSearch, setOrderNumSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
  const [deliveryDateFilter, setDeliveryDateFilter] = useState("");
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [courierFilter, setCourierFilter] = useState("ALL");
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [cityFilter, setCityFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [syncingCouriers, setSyncingCouriers] = useState(false);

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
  const [newVariantId, setNewVariantId] = useState("");
  const [newCustomItem, setNewCustomItem] = useState("");
  const [newCustomPrice, setNewCustomPrice] = useState(2500);
  const [newQty, setNewQty] = useState(1);
  const [newCourier, setNewCourier] = useState(couriers[0]?.name || "Unassigned");
  const [newDeliveryFee, setNewDeliveryFee] = useState(
    couriers[0] ? (couriers[0].flatRate ?? couriers[0].colomboRate) : 350
  );
  const [newPaymentMethod, setNewPaymentMethod] = useState<"COD" | "Bank Transfer" | "Card" | "Cash">("COD");
  const [newPriority, setNewPriority] = useState(false);

  const availableCourierNames = useMemo(() => {
    const names = new Set<string>();
    couriers.forEach((c) => names.add(c.name));
    orders.forEach((o) => {
      if (o.courierPartner && o.courierPartner !== "Unassigned") names.add(o.courierPartner);
    });
    return Array.from(names);
  }, [couriers, orders]);

  const nonDraftOrders = useMemo(
    () => orders.filter((o) => !o.isDraft && (activeBranchId === "all" || o.branchId === activeBranchId)),
    [orders, activeBranchId]
  );

  const filteredOrders = useMemo(() => {
    return nonDraftOrders.filter((o) => {
      if (customerSearch.trim()) {
        const q = customerSearch.toLowerCase();
        const match =
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q) ||
          o.trackingNo.toLowerCase().includes(q) ||
          o.items.some((i) => i.productName.toLowerCase().includes(q));
        if (!match) return false;
      }
      if (
        orderNumSearch.trim() &&
        !o.orderNumber.toLowerCase().includes(orderNumSearch.replace("#", "").toLowerCase())
      ) {
        return false;
      }
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (deliveryDateFilter && o.deliveryDate !== deliveryDateFilter) return false;
      if (paymentFilter !== "ALL" && o.paymentStatus !== paymentFilter) return false;
      if (courierFilter !== "ALL" && o.courierPartner !== courierFilter) return false;
      if (priorityOnly && !o.priority) return false;
      if (cityFilter.trim() && !o.city.toLowerCase().includes(cityFilter.toLowerCase())) return false;
      return true;
    });
  }, [
    nonDraftOrders,
    customerSearch,
    orderNumSearch,
    statusFilter,
    deliveryDateFilter,
    paymentFilter,
    courierFilter,
    priorityOnly,
    cityFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const paginatedOrders = filteredOrders.slice((page - 1) * pageSize, page * pageSize);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === paginatedOrders.length) setSelectedIds([]);
    else setSelectedIds(paginatedOrders.map((o) => o.id));
  };

  const handleSyncCouriers = async () => {
    setSyncingCouriers(true);
    await syncLiveCouriers();
    setSyncingCouriers(false);
  };

  const handleExportExcel = () => {
    downloadExcelSheet(
      `Velo-OMS-Orders-${todaySLISO()}`,
      "Orders",
      filteredOrders.map((o) => ({
        "Order #": o.orderNumber,
        "Order Date": formatSLDate(o.orderDate),
        Customer: o.customerName,
        Phone: o.customerPhone,
        City: o.city,
        Products: o.items.map((i) => `${i.productName} x${i.quantity}`).join(", "),
        "Total (LKR)": o.total,
        Payment: o.paymentStatus,
        Method: o.paymentMethod,
        Courier: o.courierPartner,
        "Waybill / Tracking": o.trackingNo,
        Status: o.status,
      }))
    );
    notify("Order Report (.xlsx) downloaded");
  };

  const handlePackingList = async () => {
    const target =
      selectedIds.length > 0
        ? filteredOrders.filter((o) => selectedIds.includes(o.id))
        : paginatedOrders;
    await downloadPackingListPDF(target, organization);
    notify(`Generated Packing List PDF for ${target.length} orders`);
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find((p) => p.variants.some((v) => v.id === newVariantId));
    const variant = product?.variants.find((v) => v.id === newVariantId);
    const unitPrice = variant ? variant.sellingPrice : Number(newCustomPrice) || 0;
    const unitCost = variant ? variant.costPrice : Math.round(unitPrice * 0.58);
    const subtotal = unitPrice * newQty;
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
      productCost: unitCost * newQty,
      paymentStatus: newPaymentMethod === "COD" ? "Pending" : "Paid",
      paidAmount: newPaymentMethod === "COD" ? 0 : total,
      paymentMethod: newPaymentMethod,
      status: "Pending",
      source: "Manual",
      priority: newPriority,
      isDraft: false,
      handler: "Staff",
      courierPartner: newCourier,
      trackingNo: "",
      contactAttempts: 0,
      comments: [],
      items: [
        {
          id: `oi-${Date.now()}`,
          productId: product?.id || `prod-manual-${Date.now()}`,
          variantId: variant?.id || `var-manual-${Date.now()}`,
          sku: variant?.sku || "MANUAL",
          productName: product?.name || newCustomItem || "Order Item",
          variantName: variant?.name || "Standard",
          quantity: newQty,
          unitPrice,
          unitCost,
          total: subtotal,
        },
      ],
    });
    setAddModalOpen(false);
    setNewCustomerName("");
    setNewCustomerPhone("");
    setNewAddress("");
    setNewCustomItem("");
  };

  return (
    <div className="space-y-4">
      {/* Velo.ai Exact 10-Stage Pipeline Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => {
              setStatusFilter("ALL");
              setPage(1);
            }}
            className={cn(
              "px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer",
              statusFilter === "ALL"
                ? "bg-[#2563EB] text-white shadow-xs"
                : "bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#EFF6FF]"
            )}
          >
            All Orders ({nonDraftOrders.length})
          </button>
          {ALL_VELO_ORDER_STATUSES.map((st) => {
            const count = nonDraftOrders.filter((o) => o.status === st).length;
            return (
              <button
                key={st}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer tabular-nums",
                  statusFilter === st
                    ? "bg-[#0F172A] text-white"
                    : "bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC]"
                )}
              >
                {st} <span className="opacity-70 ml-0.5">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleSyncCouriers()}
            disabled={syncingCouriers}
          >
            <RefreshCw className={cn("w-3.5 h-3.5 text-[#2563EB]", syncingCouriers && "animate-spin")} />
            Sync Couriers
          </Button>

          <div className="relative">
            <Button variant="secondary" size="sm" onClick={() => setMoreActionsOpen((o) => !o)}>
              More actions <ChevronDown className="w-3.5 h-3.5" />
            </Button>
            {moreActionsOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl p-2 z-30 space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-semibold text-[#94A3B8] uppercase">
                  Bulk ({selectedIds.length} selected)
                </div>
                {(["Verified", "Packed", "Assigned to Driver", "Delivered", "Return", "Cancelled"] as OrderStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      disabled={selectedIds.length === 0}
                      onClick={() => {
                        bulkUpdateOrderStatus(selectedIds, st);
                        setMoreActionsOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-xl text-xs hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                    >
                      Mark {st}
                    </button>
                  )
                )}
                <button
                  disabled={selectedIds.length === 0}
                  onClick={() => {
                    bulkAssignCourier(selectedIds, "Koombiyo");
                    setMoreActionsOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl text-xs hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                >
                  Assign Courier: Koombiyo
                </button>
                <button
                  onClick={() => {
                    void refreshLiveVeloData(false);
                    setMoreActionsOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl text-xs text-[#2563EB] hover:bg-[#EFF6FF] cursor-pointer"
                >
                  Reload Live Velo.ai Orders
                </button>
              </div>
            )}
          </div>

          <Button variant="secondary" size="sm" onClick={() => void handlePackingList()}>
            <Printer className="w-3.5 h-3.5" /> Packing List
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportExcel}>
            <Download className="w-3.5 h-3.5" /> Excel
          </Button>
          <Button variant="primary" size="sm" onClick={() => setAddModalOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Add Order
          </Button>
        </div>
      </div>

      {/* Main Orders White Card */}
      <div className="velo-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={customerSearch}
              onChange={(e) => {
                setCustomerSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer, phone, product, waybill..."
              className="pl-10"
            />
          </div>
          <div className="md:col-span-2">
            <Input
              value={orderNumSearch}
              onChange={(e) => {
                setOrderNumSearch(e.target.value);
                setPage(1);
              }}
              placeholder="ORD-XXXXXXXX..."
            />
          </div>
          <div className="md:col-span-2">
            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Statuses</option>
              {ALL_VELO_ORDER_STATUSES.map((s) => (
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
              onChange={(e) => {
                setDeliveryDateFilter(e.target.value);
                setPage(1);
              }}
              title="Order Date"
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

        {moreFiltersOpen && (
          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <label className="text-xs text-[#64748B]">
              Payment Status
              <Select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className="mt-1 bg-white">
                <option value="ALL">All Payments</option>
                <option value="Pending">Pending</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Refunded">Refunded</option>
              </Select>
            </label>
            <label className="text-xs text-[#64748B]">
              Courier Partner
              <Select value={courierFilter} onChange={(e) => setCourierFilter(e.target.value)} className="mt-1 bg-white">
                <option value="ALL">All Couriers</option>
                {availableCourierNames.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </Select>
            </label>
            <label className="text-xs text-[#64748B]">
              City
              <Input
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                placeholder="e.g. Colombo, Kandy..."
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
                Re-Route / Priority
              </label>
              <button
                onClick={() => {
                  setPaymentFilter("ALL");
                  setCourierFilter("ALL");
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
          <table className="w-full text-left border-collapse min-w-[1120px]">
            <thead>
              <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider">
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={paginatedOrders.length > 0 && selectedIds.length === paginatedOrders.length}
                    onChange={toggleSelectAll}
                    className="accent-[#2563EB]"
                  />
                </th>
                <th className="py-3 px-3">Order Number</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Products</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Total</th>
                <th className="py-3 px-3">Payment</th>
                <th className="py-3 px-3">Courier &amp; Waybill</th>
                <th className="py-3 px-3">Order Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {paginatedOrders.map((order) => {
                const selected = selectedIds.includes(order.id);
                const trackUrl = getCourierTrackingUrl(order.courierPartner, order.trackingNo);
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
                        className="accent-[#2563EB]"
                      />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-mono text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                        <span>{order.orderNumber}</span>
                        {order.priority && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEF2F2] text-[#DC2626]">
                            <Flag className="w-2.5 h-2.5" />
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
                      <div className="font-medium text-[#0F172A] max-w-[180px] truncate">{order.customerName}</div>
                      <div className="text-xs text-[#64748B] tabular-nums">{order.customerPhone}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate max-w-[180px]">{order.city}</div>
                    </td>
                    <td className="py-3.5 px-3 max-w-[220px]">
                      <div className="text-xs font-medium text-[#0F172A] truncate">
                        {order.items[0]?.productName || "Item"}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {order.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                        {order.items.length > 1 ? ` • +${order.items.length - 1} more` : ""}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#475569] tabular-nums">
                      {formatSLDate(order.orderDate)}
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-[#0F172A] tabular-nums">
                      {formatLKR(order.total)}
                    </td>
                    <td className="py-3.5 px-3">
                      <PaymentPill status={order.paymentStatus} />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="text-xs font-medium text-[#0F172A]">{order.courierPartner}</div>
                      {order.trackingNo ? (
                        trackUrl ? (
                          <a
                            href={trackUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-[#2563EB] hover:underline"
                          >
                            {order.trackingNo} <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ) : (
                          <div className="font-mono text-[11px] text-[#64748B]">{order.trackingNo}</div>
                        )
                      ) : (
                        <div className="text-[11px] text-[#94A3B8]">Pending waybill</div>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <select
                        value={order.status}
                        onChange={(e) => updateOrderStatus(order.id, e.target.value as OrderStatus)}
                        className="text-xs font-medium rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 cursor-pointer focus:outline-none focus:border-[#2563EB]"
                      >
                        {ALL_VELO_ORDER_STATUSES.map((s) => (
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
                          title="Edit Courier / Tracking / Payment"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            navigator.clipboard?.writeText(
                              `${order.orderNumber} • ${order.courierPartner} ${order.trackingNo || ""} • ${formatLKR(order.total)}`
                            );
                            notify(`Copied ${order.orderNumber} info`);
                          }}
                          className="p-1.5 rounded-full hover:bg-[#EEF2F7] text-[#475569] cursor-pointer"
                          title="Copy Order & Tracking"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteOrder(order.id)}
                          className="p-1.5 rounded-full hover:bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                          title="Remove from View"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paginatedOrders.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-sm text-[#64748B]">
                    No orders match your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EEF2F7] text-xs text-[#64748B]">
          <div>
            Showing <strong>{filteredOrders.length === 0 ? 0 : (page - 1) * pageSize + 1}</strong> to{" "}
            <strong>{Math.min(page * pageSize, filteredOrders.length)}</strong> of{" "}
            <strong>{filteredOrders.length}</strong> live orders
          </div>
          <div className="flex items-center gap-3">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1"
            >
              {[25, 50, 100].map((n) => (
                <option key={n} value={n}>{n} / page</option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Prev
              </Button>
              <span className="px-2 font-semibold text-[#0F172A]">
                {page} / {totalPages}
              </span>
              <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Add Order Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Create Manual Order"
        subtitle="Uses canonical Velo.ai ORD-XXXXXXXX format and auto-normalizes +94 phones"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Customer Name *
              <Input required value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Phone (07X → +947X) *
              <Input required value={newCustomerPhone} onChange={(e) => setNewCustomerPhone(e.target.value)} className="mt-1" placeholder="0771234567" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 text-xs font-medium text-[#475569]">
              Delivery Address *
              <Input required value={newAddress} onChange={(e) => setNewAddress(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              City *
              <Input required value={newCity} onChange={(e) => setNewCity(e.target.value)} className="mt-1" />
            </label>
          </div>
          {products.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 text-xs font-medium text-[#475569]">
                Product Variant
                <Select value={newVariantId} onChange={(e) => setNewVariantId(e.target.value)} className="mt-1">
                  <option value="">-- Select from live catalog --</option>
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
                Quantity
                <Input type="number" min={1} value={newQty} onChange={(e) => setNewQty(Number(e.target.value))} className="mt-1" />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 text-xs font-medium text-[#475569]">
                Item Description *
                <Input required value={newCustomItem} onChange={(e) => setNewCustomItem(e.target.value)} className="mt-1" />
              </label>
              <label className="text-xs font-medium text-[#475569]">
                Unit Price (LKR)
                <Input type="number" value={newCustomPrice} onChange={(e) => setNewCustomPrice(Number(e.target.value))} className="mt-1" />
              </label>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Courier Partner
              <Select
                value={newCourier}
                onChange={(e) => {
                  const chosen = e.target.value;
                  setNewCourier(chosen);
                  const resolved = resolveOrderCourierCost(
                    {
                      courierPartner: chosen,
                      city: newCity,
                      deliveryAddress: newAddress,
                      deliveryFee: newDeliveryFee,
                      total: newCustomPrice * newQty,
                      paymentMethod: newPaymentMethod,
                    },
                    couriers
                  );
                  if (resolved.matchedCourierName) {
                    setNewDeliveryFee(resolved.deliveryCharge);
                  }
                }}
                className="mt-1"
              >
                <option value="Unassigned">Unassigned</option>
                {availableCourierNames.map((name) => (
                  <option key={name} value={name}>{name}</option>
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
                <option value="COD">COD</option>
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
        title={viewOrder ? `Order ${viewOrder.orderNumber}` : ""}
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
                <Link
                  href={`/invoices/${encodeURIComponent(viewOrder.orderNumber)}?type=invoice`}
                  className="px-3.5 py-1.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold"
                >
                  Open Invoice
                </Link>
                <Link
                  href={`/invoices/${encodeURIComponent(viewOrder.orderNumber)}?type=waybill`}
                  className="px-3.5 py-1.5 rounded-full bg-[#0F172A] text-white text-xs font-semibold"
                >
                  4×6 Waybill Slip
                </Link>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1.5">
              <div><span className="text-[#64748B]">Address:</span> {viewOrder.deliveryAddress}, {viewOrder.city}</div>
              <div><span className="text-[#64748B]">Courier:</span> {viewOrder.courierPartner} • Waybill: <strong>{viewOrder.trackingNo || "Not assigned"}</strong></div>
              {viewOrder.notes && <div><span className="text-[#64748B]">Live Courier / Order Notes:</span> {viewOrder.notes}</div>}
            </div>
            <div className="space-y-2">
              {viewOrder.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3 rounded-xl border border-[#E2E8F0] text-sm">
                  <div>
                    <div className="font-medium">{item.productName}</div>
                    <div className="text-xs text-[#64748B]">{item.variantName} × {item.quantity}</div>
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

      {/* Edit Courier, Waybill & Payment Modal (persists live to Velo.ai) */}
      <Modal
        open={Boolean(editOrder)}
        onClose={() => setEditOrder(null)}
        title={editOrder ? `Edit Order ${editOrder.orderNumber}` : ""}
        subtitle="Changes sync directly to your Velo.ai orders database"
      >
        {editOrder && (
          <div className="space-y-4">
            <label className="block text-xs font-medium text-[#475569]">
              Courier Partner
              <Select defaultValue={editOrder.courierPartner} id="edit-courier" className="mt-1">
                <option value="Unassigned">Unassigned</option>
                {availableCourierNames.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </Select>
            </label>
            <label className="block text-xs font-medium text-[#475569]">
              Waybill / Tracking Number
              <Input defaultValue={editOrder.trackingNo} id="edit-tracking" className="mt-1" placeholder="e.g. KMB-123456 or RA0..." />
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
                Save &amp; Sync to Velo.ai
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
    <Suspense fallback={<div className="velo-card p-8 text-sm text-[#64748B]">Loading live orders...</div>}>
      <OrdersContent />
    </Suspense>
  );
}
