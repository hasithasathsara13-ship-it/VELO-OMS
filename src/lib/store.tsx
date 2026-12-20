"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import type {
  BankAccount,
  Branch,
  CalendarEvent,
  Category,
  CourierPartner,
  Customer,
  CustomerReturn,
  Expense,
  GRN,
  Order,
  OrderStatus,
  Organization,
  OtherIncome,
  PaymentStatus,
  Product,
  StaffMember,
  Supplier,
  SupplierReturn,
  VeloIntegrationState,
  VeloSyncLog,
} from "@/types/oms";
import {
  INITIAL_BANK_ACCOUNTS,
  INITIAL_BRANCHES,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CATEGORIES,
  INITIAL_COURIERS,
  INITIAL_CUSTOMER_RETURNS,
  INITIAL_CUSTOMERS,
  INITIAL_EXPENSES,
  INITIAL_GRNS,
  INITIAL_ORDERS,
  INITIAL_ORGANIZATION,
  INITIAL_OTHER_INCOME,
  INITIAL_PRODUCTS,
  INITIAL_STAFF,
  INITIAL_SUPPLIER_RETURNS,
  INITIAL_SUPPLIERS,
  INITIAL_VELO_INTEGRATION,
} from "@/lib/mock-data";
import { normalizeSLPhone, todaySLISO } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace-context";

interface OMSContextValue {
  organization: Organization;
  branches: Branch[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  dateRange: { from: string; to: string };
  setDateRange: (range: { from: string; to: string }) => void;
  products: Product[];
  categories: Category[];
  customers: Customer[];
  orders: Order[];
  suppliers: Supplier[];
  grns: GRN[];
  supplierReturns: SupplierReturn[];
  customerReturns: CustomerReturn[];
  bankAccounts: BankAccount[];
  expenses: Expense[];
  otherIncome: OtherIncome[];
  calendarEvents: CalendarEvent[];
  velo: VeloIntegrationState;
  couriers: CourierPartner[];
  staff: StaffMember[];
  uoms: string[];
  loadingLiveData: boolean;
  isLiveVeloConnected: boolean;
  refreshLiveVeloData: (silent?: boolean) => Promise<void>;
  syncLiveCouriers: () => Promise<void>;
  toast: string | null;
  notify: (message: string) => void;
  copilotOpen: boolean;
  setCopilotOpen: (open: boolean) => void;
  addOrder: (order: Omit<Order, "id" | "orderNumber"> & { orderNumber?: string }) => Order;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  updateOrderPaymentStatus: (orderId: string, paymentStatus: PaymentStatus, paidAmount?: number) => void;
  updateOrderTracking: (orderId: string, courierPartner: string, trackingNo: string) => void;
  updateOrderContactAttempts: (orderId: string, delta: number) => void;
  addOrderComment: (orderId: string, text: string, author?: string) => void;
  deleteOrder: (orderId: string) => void;
  convertDraftToOrder: (orderId: string) => void;
  bulkUpdateOrderStatus: (orderIds: string[], status: OrderStatus) => void;
  bulkAssignCourier: (orderIds: string[], courier: string) => void;
  bulkReconcileOrders: (orderIds: string[]) => void;
  addProduct: (product: Omit<Product, "id" | "createdAt">) => void;
  updateProduct: (product: Product) => void;
  updateVariantStock: (
    productId: string,
    variantId: string,
    patch: {
      onHand?: number;
      sellingPrice?: number;
      costPrice?: number;
      lowStockThreshold?: number;
      isUnlimitedStock?: boolean;
    }
  ) => Promise<boolean>;
  toggleArchiveProduct: (productId: string) => void;
  deleteProduct: (productId: string) => void;
  bulkChangePrices: (updates: { productId: string; variantId: string; sellingPrice: number }[]) => void;
  addUom: (uom: string) => void;
  addCategory: (cat: Omit<Category, "id" | "productCount">) => void;
  addGRN: (grn: Omit<GRN, "id" | "grnNumber">) => void;
  addCustomerReturn: (ret: Omit<CustomerReturn, "id" | "returnNumber">) => void;
  addSupplierReturn: (ret: Omit<SupplierReturn, "id" | "returnNumber">) => void;
  addCustomer: (customer: Omit<Customer, "id" | "totalOrders" | "deliveredOrders" | "returnedOrders" | "totalSpent">) => Customer;
  addSupplier: (supplier: Omit<Supplier, "id" | "totalPurchased">) => void;
  addBankAccount: (account: Omit<BankAccount, "id">) => void;
  addExpense: (expense: Omit<Expense, "id">) => void;
  addOtherIncome: (income: Omit<OtherIncome, "id">) => void;
  addCalendarEvent: (event: Omit<CalendarEvent, "id">) => void;
  updateOrganization: (patch: Partial<Organization>) => void;
  addBranch: (branch: Omit<Branch, "id">) => void;
  addCourier: (courier: Omit<CourierPartner, "id">) => void;
  updateCourier: (courier: CourierPartner) => void;
  deleteCourier: (courierId: string) => void;
  addStaff: (member: Omit<StaffMember, "id">) => void;
  connectVelo: (payload: { email: string; veloUserId: string; workspaceId: string; workspaceName: string }) => void;
  disconnectVelo: () => void;
  toggleVeloStream: (stream: keyof VeloIntegrationState["streams"]) => void;
  triggerVeloSync: (streamLabel?: VeloSyncLog["stream"]) => Promise<void>;
}

const OMSContext = createContext<OMSContextValue | null>(null);

export function OMSProvider({ children }: { children: React.ReactNode }) {
  const { activeOrganization, user, authenticated } = useWorkspace();
  const [organization, setOrganization] = useState<Organization>(INITIAL_ORGANIZATION);
  const [branches, setBranches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [activeBranchId, setActiveBranchId] = useState<string>("all");
  const [dateRange, setDateRange] = useState(() => {
    const today = todaySLISO();
    return { from: `${today.slice(0, 7)}-01`, to: today };
  });
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [grns, setGrns] = useState<GRN[]>(INITIAL_GRNS);
  const [supplierReturns, setSupplierReturns] = useState<SupplierReturn[]>(INITIAL_SUPPLIER_RETURNS);
  const [customerReturns, setCustomerReturns] = useState<CustomerReturn[]>(INITIAL_CUSTOMER_RETURNS);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>(INITIAL_BANK_ACCOUNTS);
  const [expenses, setExpenses] = useState<Expense[]>(INITIAL_EXPENSES);
  const [otherIncome, setOtherIncome] = useState<OtherIncome[]>(INITIAL_OTHER_INCOME);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(INITIAL_CALENDAR_EVENTS);
  const [velo, setVelo] = useState<VeloIntegrationState>(INITIAL_VELO_INTEGRATION);
  const [couriers, setCouriers] = useState<CourierPartner[]>(INITIAL_COURIERS);
  const [staff, setStaff] = useState<StaffMember[]>(INITIAL_STAFF);
  const [uoms, setUoms] = useState<string[]>(["pcs", "kg", "g", "ml", "box", "pack"]);
  const [loadingLiveData, setLoadingLiveData] = useState(false);
  const [isLiveVeloConnected, setIsLiveVeloConnected] = useState(false);
  const hydratedOrgIdRef = useRef<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Load 100% REAL LIVE DATA from signed-in Velo.ai business (orders, products, customers, messages)
  const refreshLiveVeloData = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingLiveData(true);
      try {
        const res = await fetch("/api/velo-live/bootstrap", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!data.connected) {
          setIsLiveVeloConnected(false);
          return;
        }

        setIsLiveVeloConnected(true);

        const shopId = String(data.shopId || "");
        let storedLogo: string | undefined;
        try {
          storedLogo = window.localStorage.getItem(`velo_org_logo:${shopId}`) || undefined;
        } catch {
          storedLogo = undefined;
        }

        if (data.organization) {
          setOrganization((prev) => ({
            ...prev,
            ...data.organization,
            logoUrl: storedLogo ?? prev.logoUrl,
          }));
        }

        if (Array.isArray(data.products)) setProducts(data.products);
        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (Array.isArray(data.customers)) setCustomers(data.customers);

        // Hydrate Courier Rate Cards strictly from connected Velo.ai couriers + any user-edited/custom saved cards
        if (Array.isArray(data.connectedCouriers)) {
          const liveCouriers = data.connectedCouriers as CourierPartner[];
          let savedCouriers: CourierPartner[] = [];
          let deletedIds: string[] = [];
          try {
            const rawSaved = window.localStorage.getItem(`velo_oms_ledger:${shopId}`);
            if (rawSaved) {
              const parsed = JSON.parse(rawSaved);
              if (Array.isArray(parsed.couriers)) savedCouriers = parsed.couriers;
              if (Array.isArray(parsed.deletedCourierKeys)) deletedIds = parsed.deletedCourierKeys;
            }
          } catch {
            savedCouriers = [];
          }

          setCouriers((prev) => {
            // Merge in-memory state + saved localStorage + freshly detected Velo.ai connected couriers
            const merged: CourierPartner[] = [];
            const seen = new Set<string>();
            const normKey = (c: CourierPartner) =>
              (c.providerKey || c.name).toLowerCase().replace(/[\s_-]+/g, "");

            for (const item of [...prev, ...savedCouriers]) {
              const k = normKey(item);
              if (!k || seen.has(k)) continue;
              seen.add(k);
              merged.push(item);
            }

            for (const lc of liveCouriers) {
              const lcKey = normKey(lc);
              if (!lcKey || deletedIds.includes(lcKey)) continue;
              const existingIdx = merged.findIndex((m) => normKey(m) === lcKey);
              if (existingIdx === -1) {
                merged.push(lc);
              } else {
                merged[existingIdx] = { ...merged[existingIdx], connectedFromVelo: true };
              }
            }
            return merged;
          });
        }

        setVelo((prev) => ({
          ...prev,
          connected: true,
          email: data.email || prev.email,
          workspaceId: shopId || prev.workspaceId,
          workspaceName: data.businessName || prev.workspaceName,
          lastSyncedAt: data.syncedAt || new Date().toISOString(),
          logs: [
            {
              id: `live-${Date.now()}`,
              timestamp: data.syncedAt || new Date().toISOString(),
              stream: "Full Sync",
              direction: "Bi-Directional",
              recordsProcessed:
                (data.orders?.length || 0) +
                (data.products?.length || 0) +
                (data.customers?.length || 0),
              status: "Success",
              message: `Loaded ${data.orders?.length || 0} live orders, ${data.products?.length || 0} products & ${data.customers?.length || 0} customers from ${data.businessName}.`,
            },
            ...prev.logs.slice(0, 19),
          ],
        }));

        if (!silent) {
          notify(`Synced ${data.orders?.length || 0} live orders from ${data.businessName}`);
        }
      } catch {
        // ignore transient network errors
      } finally {
        if (!silent) setLoadingLiveData(false);
      }
    },
    [notify]
  );

  // Hydrate live Velo.ai data automatically whenever authenticated user changes
  useEffect(() => {
    if (!authenticated || !user) {
      setOrders([]);
      setProducts([]);
      setCustomers([]);
      setCategories([]);
      setIsLiveVeloConnected(false);
      return;
    }
    void refreshLiveVeloData(true);
  }, [authenticated, user?.id, refreshLiveVeloData]);

  // Background 45s real-time polling when live Velo.ai business is connected
  useEffect(() => {
    if (!isLiveVeloConnected) return;
    const interval = setInterval(() => {
      void refreshLiveVeloData(true);
    }, 45_000);
    return () => clearInterval(interval);
  }, [isLiveVeloConnected, refreshLiveVeloData]);

  // Sync active organization metadata from WorkspaceProvider
  useEffect(() => {
    if (!activeOrganization) return;
    const validPlan: Organization["plan"] =
      activeOrganization.plan === "Velo OMS Starter" ||
      activeOrganization.plan === "Velo OMS Max" ||
      activeOrganization.plan === "Velo OMS Pro"
        ? activeOrganization.plan
        : "Velo OMS Pro";

    let storedLogo: string | undefined;
    try {
      storedLogo =
        window.localStorage.getItem(`velo_org_logo:${activeOrganization.shopId}`) || undefined;
    } catch {
      storedLogo = undefined;
    }

    setOrganization((prev) => ({
      ...prev,
      id: activeOrganization.shopId,
      name: isLiveVeloConnected && prev.name !== "Velo Workspace" ? prev.name : activeOrganization.name,
      logoUrl: storedLogo ?? (prev.id === activeOrganization.shopId ? prev.logoUrl : undefined),
      plan: validPlan,
      city: activeOrganization.city || prev.city,
      brNumber: activeOrganization.brNumber || prev.brNumber,
      monthlyOrderLimit: activeOrganization.monthlyOrderLimit ?? prev.monthlyOrderLimit,
      subscriptionStatus: activeOrganization.subscriptionStatus,
      subscriptionExpiresAt: activeOrganization.subscriptionExpiresAt,
    }));
  }, [activeOrganization, isLiveVeloConnected]);

  // Hydrate per-shop OMS ledger & ops data from localStorage whenever active organization changes
  useEffect(() => {
    if (typeof window === "undefined" || !organization.id || organization.id === "org-unlinked") return;
    try {
      const saved = window.localStorage.getItem(`velo_oms_ledger:${organization.id}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.expenses)) setExpenses(parsed.expenses);
        if (Array.isArray(parsed.otherIncome)) setOtherIncome(parsed.otherIncome);
        if (Array.isArray(parsed.bankAccounts)) setBankAccounts(parsed.bankAccounts);
        if (Array.isArray(parsed.suppliers)) setSuppliers(parsed.suppliers);
        if (Array.isArray(parsed.grns)) setGrns(parsed.grns);
        if (Array.isArray(parsed.supplierReturns)) setSupplierReturns(parsed.supplierReturns);
        if (Array.isArray(parsed.customerReturns)) setCustomerReturns(parsed.customerReturns);
        if (Array.isArray(parsed.calendarEvents)) setCalendarEvents(parsed.calendarEvents);
        if (Array.isArray(parsed.staff)) setStaff(parsed.staff);
        if (Array.isArray(parsed.branches) && parsed.branches.length > 0) setBranches(parsed.branches);
        if (Array.isArray(parsed.couriers) && parsed.couriers.length > 0) {
          setCouriers((prev) => {
            const merged = [...(parsed.couriers as CourierPartner[])];
            for (const p of prev) {
              const pk = (p.providerKey || p.name).toLowerCase().replace(/[\s_-]+/g, "");
              if (!merged.some((m) => (m.providerKey || m.name).toLowerCase().replace(/[\s_-]+/g, "") === pk)) {
                merged.push(p);
              }
            }
            return merged;
          });
        }
      }
    } catch {
      // ignore corrupted storage
    } finally {
      hydratedOrgIdRef.current = organization.id;
    }
  }, [organization.id]);

  // Persist OMS ledger & ops tables per organization automatically (only after hydration completes)
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !organization.id ||
      organization.id === "org-unlinked" ||
      hydratedOrgIdRef.current !== organization.id
    ) {
      return;
    }
    try {
      let existingDeletedKeys: string[] = [];
      try {
        const prevRaw = window.localStorage.getItem(`velo_oms_ledger:${organization.id}`);
        if (prevRaw) {
          const prevParsed = JSON.parse(prevRaw);
          if (Array.isArray(prevParsed.deletedCourierKeys)) {
            existingDeletedKeys = prevParsed.deletedCourierKeys;
          }
        }
      } catch {
        existingDeletedKeys = [];
      }
      window.localStorage.setItem(
        `velo_oms_ledger:${organization.id}`,
        JSON.stringify({
          expenses,
          otherIncome,
          bankAccounts,
          suppliers,
          grns,
          supplierReturns,
          customerReturns,
          calendarEvents,
          staff,
          branches,
          couriers,
          deletedCourierKeys: existingDeletedKeys,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    organization.id,
    expenses,
    otherIncome,
    bankAccounts,
    suppliers,
    grns,
    supplierReturns,
    customerReturns,
    calendarEvents,
    staff,
    branches,
    couriers,
  ]);

  // Global Cmd+K / Ctrl+K shortcut for Velo Brain Copilot
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCopilotOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const appendVeloLog = useCallback((log: Omit<VeloSyncLog, "id" | "timestamp">) => {
    setVelo((prev) => ({
      ...prev,
      lastSyncedAt: new Date().toISOString(),
      logs: [
        {
          ...log,
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
        },
        ...prev.logs.slice(0, 29),
      ],
    }));
  }, []);

  const adjustStock = useCallback(
    (
      items: { productId: string; variantId: string; quantity: number }[],
      mode: "reserve" | "ship" | "release" | "restock"
    ) => {
      setProducts((prev) =>
        prev.map((prod) => {
          const matching = items.filter((i) => i.productId === prod.id);
          if (matching.length === 0) return prod;
          return {
            ...prod,
            variants: prod.variants.map((v) => {
              const item = matching.find((i) => i.variantId === v.id);
              if (!item) return v;
              if (mode === "reserve") return { ...v, committed: v.committed + item.quantity };
              if (mode === "ship")
                return {
                  ...v,
                  onHand: Math.max(0, v.onHand - item.quantity),
                  committed: Math.max(0, v.committed - item.quantity),
                };
              if (mode === "release") return { ...v, committed: Math.max(0, v.committed - item.quantity) };
              return { ...v, onHand: v.onHand + item.quantity };
            }),
          };
        })
      );
    },
    []
  );

  const syncOrderPatchToVelo = useCallback(
    async (patch: {
      orderId: string;
      status?: OrderStatus;
      trackingNo?: string;
      courierPartner?: string;
      paymentStatus?: PaymentStatus;
      notes?: string;
    }) => {
      if (!isLiveVeloConnected) return;
      try {
        await fetch("/api/velo-live/orders/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
      } catch {
        // ignore transient errors
      }
    },
    [isLiveVeloConnected]
  );

  const syncLiveCouriers = useCallback(async () => {
    try {
      const res = await fetch("/api/velo-live/courier/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Courier sync unavailable");
        return;
      }
      await refreshLiveVeloData(true);
      notify(
        `Live courier sync checked ${data.checked || 0} parcels (${data.updatedCount || 0} updated)`
      );
    } catch {
      notify("Could not reach live courier sync endpoint");
    }
  }, [refreshLiveVeloData, notify]);

  const addOrder: OMSContextValue["addOrder"] = useCallback(
    (payload) => {
      const tempId = `ord-${Date.now()}`;
      const nextNum =
        payload.orderNumber ||
        (payload.isDraft
          ? `DFT-${Date.now().toString().slice(-4)}`
          : `ORD-${Date.now().toString(16).slice(-8).toUpperCase()}`);
      const newOrder: Order = {
        ...payload,
        id: tempId,
        orderNumber: nextNum,
        customerPhone: normalizeSLPhone(payload.customerPhone),
      };
      setOrders((prev) => [newOrder, ...prev]);

      if (!newOrder.isDraft && (newOrder.status === "Pending" || newOrder.status === "Verified" || newOrder.status === "Packed")) {
        adjustStock(newOrder.items, "reserve");
      }

      if (!newOrder.isDraft && isLiveVeloConnected) {
        const productSummary = newOrder.items
          .map((i) => `${i.quantity} x ${i.productName}${i.variantName && i.variantName !== "Standard" ? ` (${i.variantName})` : ""}`)
          .join(", ");
        void fetch("/api/velo-live/orders/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerName: newOrder.customerName,
            customerPhone: newOrder.customerPhone,
            deliveryAddress: newOrder.deliveryAddress,
            city: newOrder.city,
            productSummary,
            total: newOrder.total,
            deliveryFee: newOrder.deliveryFee,
            paymentMethod: newOrder.paymentMethod,
            courierPartner: newOrder.courierPartner,
            notes: newOrder.notes,
          }),
        })
          .then((r) => r.json())
          .then((data) => {
            if (data?.synced && data.id) {
              setOrders((prev) =>
                prev.map((o) =>
                  o.id === tempId
                    ? { ...o, id: String(data.id), orderNumber: String(data.orderNumber || o.orderNumber) }
                    : o
                )
              );
              notify(`Order ${data.orderNumber} created & synced to Velo.ai`);
            }
          })
          .catch(() => null);
      }

      setCustomers((prev) => {
        const phone = newOrder.customerPhone;
        const existing = prev.find((c) => c.phone === phone);
        if (existing) {
          return prev.map((c) =>
            c.id === existing.id
              ? {
                  ...c,
                  totalOrders: c.totalOrders + (newOrder.isDraft ? 0 : 1),
                  totalSpent: c.totalSpent + (newOrder.isDraft ? 0 : newOrder.total),
                  lastOrderDate: todaySLISO(),
                }
              : c
          );
        }
        return [
          {
            id: `cust-${Date.now()}`,
            name: newOrder.customerName,
            phone,
            address: newOrder.deliveryAddress,
            city: newOrder.city,
            district: newOrder.district || newOrder.city,
            totalOrders: newOrder.isDraft ? 0 : 1,
            deliveredOrders: 0,
            returnedOrders: 0,
            totalSpent: newOrder.isDraft ? 0 : newOrder.total,
            syncedWithVelo: velo.connected,
            lastOrderDate: todaySLISO(),
          },
          ...prev,
        ];
      });

      notify(newOrder.isDraft ? `Draft ${newOrder.orderNumber} saved` : `Order ${newOrder.orderNumber} created`);
      return newOrder;
    },
    [adjustStock, velo.connected, notify]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, newStatus: OrderStatus) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target || target.status === newStatus) return;

      const wasUnshipped =
        target.status === "Pending" || target.status === "Verified" || target.status === "Packed";
      if (!target.isDraft) {
        if (
          wasUnshipped &&
          (newStatus === "At Dest. Warehouse" ||
            newStatus === "Assigned to Driver" ||
            newStatus === "Delivered")
        ) {
          adjustStock(target.items, "ship");
        } else if (wasUnshipped && newStatus === "Cancelled") {
          adjustStock(target.items, "release");
        } else if (newStatus === "Return") {
          adjustStock(target.items, "restock");
        }
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: newStatus,
                paymentStatus:
                  newStatus === "Delivered"
                    ? "Paid"
                    : newStatus === "Return" || newStatus === "Cancelled"
                      ? "Refunded"
                      : o.paymentStatus,
                paidAmount:
                  newStatus === "Delivered"
                    ? o.total
                    : newStatus === "Return" || newStatus === "Cancelled"
                      ? 0
                      : o.paidAmount,
              }
            : o
        )
      );

      void syncOrderPatchToVelo({ orderId, status: newStatus });

      if (velo.connected && velo.streams.outboundStatusWhatsApp) {
        appendVeloLog({
          stream: "Status Outbound",
          direction: "Outbound",
          recordsProcessed: 1,
          status: "Success",
          message: `Synced '${newStatus}' to live Velo.ai for ${target.orderNumber} (${target.customerPhone}).`,
        });
      }
      notify(`Order ${target.orderNumber} updated to ${newStatus}`);
    },
    [orders, adjustStock, syncOrderPatchToVelo, velo.connected, velo.streams.outboundStatusWhatsApp, appendVeloLog, notify]
  );

  const updateOrderPaymentStatus = useCallback(
    (orderId: string, paymentStatus: PaymentStatus, paidAmount?: number) => {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                paymentStatus,
                paidAmount:
                  paidAmount ??
                  (paymentStatus === "Paid" ? o.total : paymentStatus === "Pending" ? 0 : o.paidAmount),
              }
            : o
        )
      );
      void syncOrderPatchToVelo({ orderId, paymentStatus });
      notify(`Payment status updated to ${paymentStatus}`);
    },
    [syncOrderPatchToVelo, notify]
  );

  const updateOrderTracking = useCallback(
    (orderId: string, courierPartner: string, trackingNo: string) => {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, courierPartner, trackingNo } : o))
      );
      void syncOrderPatchToVelo({ orderId, courierPartner, trackingNo });
      notify(`Tracking ${trackingNo || "updated"} assigned (${courierPartner})`);
    },
    [syncOrderPatchToVelo, notify]
  );

  const updateOrderContactAttempts = useCallback((orderId: string, delta: number) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, contactAttempts: Math.max(0, o.contactAttempts + delta) } : o
      )
    );
  }, []);

  const addOrderComment = useCallback(
    (orderId: string, text: string, author = "Staff") => {
      if (!text.trim()) return;
      const clean = text.trim();
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                notes: clean,
                comments: [
                  ...o.comments,
                  { id: `c-${Date.now()}`, author, text: clean, createdAt: new Date().toISOString() },
                ],
              }
            : o
        )
      );
      void syncOrderPatchToVelo({ orderId, notes: clean });
      notify("Delivery note saved");
    },
    [syncOrderPatchToVelo, notify]
  );

  const deleteOrder = useCallback(
    (orderId: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (target && !target.isDraft && (target.status === "Pending" || target.status === "Verified")) {
        adjustStock(target.items, "release");
      }
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      notify("Order removed from view");
    },
    [orders, adjustStock, notify]
  );

  const convertDraftToOrder = useCallback(
    (orderId: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) return;
      const confirmedNo = `ORD-${Date.now().toString(16).slice(-8).toUpperCase()}`;
      adjustStock(target.items, "reserve");
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, isDraft: false, status: "Pending", orderNumber: confirmedNo } : o
        )
      );

      if (isLiveVeloConnected) {
        const productSummary = target.items
          .map((i) => `${i.productName}${i.variantName && i.variantName !== "Standard" ? ` (${i.variantName})` : ""} x${i.quantity}`)
          .join(", ");
        void fetch("/api/velo-live/orders/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerName: target.customerName,
            customerPhone: target.customerPhone,
            deliveryAddress: `${target.deliveryAddress}, ${target.city}`,
            productName: productSummary || "OMS Order",
            totalPrice: target.total,
            deliveryCharge: target.deliveryFee,
            discountAmount: target.discount,
            paymentMethod: target.paymentMethod,
            paymentStatus: target.paymentStatus,
            notes: target.notes,
            status: "Pending",
          }),
        })
          .then((r) => r.json())
          .then((data) => {
            if (data?.synced && data.id) {
              setOrders((prev) =>
                prev.map((o) =>
                  o.id === orderId
                    ? { ...o, id: data.id, orderNumber: data.orderNumber || confirmedNo }
                    : o
                )
              );
              appendVeloLog({
                stream: "Status Outbound",
                direction: "Outbound",
                status: "Success",
                recordsProcessed: 1,
                message: `Converted draft into live Velo.ai order ${data.orderNumber || confirmedNo}.`,
              });
            }
          })
          .catch(() => undefined);
      }

      notify(`Draft converted to Confirmed Order ${confirmedNo}`);
    },
    [orders, adjustStock, isLiveVeloConnected, appendVeloLog, notify]
  );

  const bulkUpdateOrderStatus = useCallback(
    (orderIds: string[], status: OrderStatus) => {
      orderIds.forEach((id) => updateOrderStatus(id, status));
      notify(`Updated ${orderIds.length} orders to ${status}`);
    },
    [updateOrderStatus, notify]
  );

  const bulkAssignCourier = useCallback(
    (orderIds: string[], courier: string) => {
      setOrders((prev) =>
        prev.map((o) => (orderIds.includes(o.id) ? { ...o, courierPartner: courier } : o))
      );
      orderIds.forEach((id) => void syncOrderPatchToVelo({ orderId: id, courierPartner: courier }));
      notify(`Assigned ${courier} to ${orderIds.length} orders`);
    },
    [syncOrderPatchToVelo, notify]
  );

  const bulkReconcileOrders = useCallback(
    (orderIds: string[]) => {
      setOrders((prev) =>
        prev.map((o) =>
          orderIds.includes(o.id)
            ? { ...o, status: "Delivered", paymentStatus: "Paid", paidAmount: o.total }
            : o
        )
      );
      orderIds.forEach((id) =>
        void syncOrderPatchToVelo({ orderId: id, status: "Delivered", paymentStatus: "Paid" })
      );
      notify(`Reconciled ${orderIds.length} COD orders as Delivered & Paid`);
    },
    [syncOrderPatchToVelo, notify]
  );

  const syncProductVariantsToVelo = useCallback(
    async (
      productId: string,
      variants: {
        variantName: string;
        onHand?: number;
        sellingPrice?: number;
        costPrice?: number;
        isUnlimitedStock?: boolean;
      }[]
    ): Promise<boolean> => {
      if (!isLiveVeloConnected) return false;
      try {
        const res = await fetch("/api/velo-live/products/stock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, variants }),
        });
        const data = await res.json();
        return Boolean(res.ok && data.synced);
      } catch {
        return false;
      }
    },
    [isLiveVeloConnected]
  );

  const addProduct: OMSContextValue["addProduct"] = useCallback(
    (prod) => {
      const tempId = `prod-${Date.now()}`;
      const created: Product = { ...prod, id: tempId, createdAt: new Date().toISOString() };
      setProducts((prev) => [created, ...prev]);

      if (isLiveVeloConnected && prod.syncToVelo) {
        void fetch("/api/velo-live/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: prod.name,
            description: prod.description,
            categoryName: prod.categoryName,
            brand: prod.brand,
            uom: prod.uom,
            variants: prod.variants.map((v) => ({
              name: v.name,
              sku: v.sku,
              sellingPrice: v.sellingPrice,
              costPrice: v.costPrice,
              onHand: v.onHand,
            })),
          }),
        })
          .then((r) => r.json())
          .then((data) => {
            if (data?.synced && data.productId) {
              setProducts((prev) =>
                prev.map((p) => (p.id === tempId ? { ...p, id: String(data.productId) } : p))
              );
              appendVeloLog({
                stream: "Products & Inventory",
                direction: "Outbound",
                recordsProcessed: prod.variants.length,
                status: "Success",
                message: `Created '${prod.name}' directly in Velo.ai chatbot catalog.`,
              });
              notify(`'${prod.name}' created & synced to Velo.ai chatbot`);
            } else {
              notify(`Product '${prod.name}' added locally`);
            }
          })
          .catch(() => notify(`Product '${prod.name}' added locally`));
      } else {
        notify(`Product '${prod.name}' added`);
      }
    },
    [isLiveVeloConnected, appendVeloLog, notify]
  );

  const updateProduct = useCallback(
    (product: Product) => {
      setProducts((prev) => prev.map((p) => (p.id === product.id ? product : p)));
      if (isLiveVeloConnected) {
        void fetch("/api/velo-live/products", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: product.id,
            name: product.name,
            description: product.description,
            categoryName: product.categoryName,
            archived: product.archived,
          }),
        });
        void syncProductVariantsToVelo(
          product.id,
          product.variants.map((v) => ({
            variantName: v.name,
            onHand: v.onHand,
            sellingPrice: v.sellingPrice,
            costPrice: v.costPrice,
            isUnlimitedStock: v.isUnlimitedStock,
          }))
        );
      }
      notify(`Updated '${product.name}' & synced to Velo.ai`);
    },
    [isLiveVeloConnected, syncProductVariantsToVelo, notify]
  );

  const updateVariantStock: OMSContextValue["updateVariantStock"] = useCallback(
    async (productId, variantId, patch) => {
      const targetProd = products.find((p) => p.id === productId);
      const targetVar = targetProd?.variants.find((v) => v.id === variantId);
      if (!targetProd || !targetVar) return false;

      const nextOnHand =
        patch.onHand !== undefined ? Math.max(0, Math.trunc(patch.onHand)) : targetVar.onHand;
      const nextPrice =
        patch.sellingPrice !== undefined ? Math.max(0, patch.sellingPrice) : targetVar.sellingPrice;
      const nextCost =
        patch.costPrice !== undefined ? Math.max(0, patch.costPrice) : targetVar.costPrice;
      const nextThreshold =
        patch.lowStockThreshold !== undefined
          ? Math.max(0, Math.trunc(patch.lowStockThreshold))
          : targetVar.lowStockThreshold;
      const nextUnlimited =
        patch.isUnlimitedStock !== undefined ? patch.isUnlimitedStock : targetVar.isUnlimitedStock;

      setProducts((prev) =>
        prev.map((p) =>
          p.id !== productId
            ? p
            : {
                ...p,
                variants: p.variants.map((v) =>
                  v.id !== variantId
                    ? v
                    : {
                        ...v,
                        onHand: nextOnHand,
                        sellingPrice: nextPrice,
                        costPrice: nextCost,
                        lowStockThreshold: nextThreshold,
                        isUnlimitedStock: nextUnlimited,
                      }
                ),
              }
        )
      );

      const synced = await syncProductVariantsToVelo(productId, [
        {
          variantName: targetVar.name,
          onHand: nextOnHand,
          sellingPrice: nextPrice,
          costPrice: nextCost,
          isUnlimitedStock: nextUnlimited,
        },
      ]);

      if (synced) {
        appendVeloLog({
          stream: "Products & Inventory",
          direction: "Outbound",
          recordsProcessed: 1,
          status: "Success",
          message: `Updated ${targetProd.name} (${targetVar.name}) → Stock: ${nextOnHand}${
            nextOnHand === 0 ? " (Out of Stock in Velo.ai bot)" : ""
          }, Price: Rs ${nextPrice}.`,
        });
        notify(
          `${targetProd.name} (${targetVar.name}) synced to Velo.ai chatbot (Stock: ${nextOnHand})`
        );
      } else {
        notify(`Updated ${targetProd.name} (${targetVar.name}) stock to ${nextOnHand}`);
      }
      return synced;
    },
    [products, syncProductVariantsToVelo, appendVeloLog, notify]
  );

  const toggleArchiveProduct = useCallback(
    (productId: string) => {
      const target = products.find((p) => p.id === productId);
      const nextArchived = target ? !target.archived : true;
      setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, archived: nextArchived } : p)));
      if (isLiveVeloConnected) {
        void fetch("/api/velo-live/products", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, archived: nextArchived }),
        });
      }
      notify(nextArchived ? "Product archived & hidden from Velo.ai bot" : "Product restored in Velo.ai bot");
    },
    [products, isLiveVeloConnected, notify]
  );

  const deleteProduct = useCallback(
    (productId: string) => {
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      if (isLiveVeloConnected) {
        void fetch(`/api/velo-live/products?id=${encodeURIComponent(productId)}`, {
          method: "DELETE",
        });
      }
      notify("Product deleted from OMS & Velo.ai");
    },
    [isLiveVeloConnected, notify]
  );

  const bulkChangePrices = useCallback(
    (updates: { productId: string; variantId: string; sellingPrice: number }[]) => {
      const byProduct = new Map<string, { variantName: string; sellingPrice: number }[]>();
      products.forEach((p) => {
        p.variants.forEach((v) => {
          const u = updates.find((x) => x.productId === p.id && x.variantId === v.id);
          if (u && u.sellingPrice !== v.sellingPrice) {
            const list = byProduct.get(p.id) || [];
            list.push({ variantName: v.name, sellingPrice: u.sellingPrice });
            byProduct.set(p.id, list);
          }
        });
      });

      setProducts((prev) =>
        prev.map((p) => ({
          ...p,
          variants: p.variants.map((v) => {
            const u = updates.find((x) => x.productId === p.id && x.variantId === v.id);
            return u ? { ...v, sellingPrice: u.sellingPrice } : v;
          }),
        }))
      );

      byProduct.forEach((variantPatches, prodId) => {
        void syncProductVariantsToVelo(prodId, variantPatches);
      });

      notify(`Updated prices for ${updates.length} variants & synced to Velo.ai`);
    },
    [products, syncProductVariantsToVelo, notify]
  );

  const addUom = useCallback(
    (uom: string) => {
      const clean = uom.trim().toLowerCase();
      if (!clean || uoms.includes(clean)) return;
      setUoms((prev) => [...prev, clean]);
      notify(`Added UOM '${clean}'`);
    },
    [uoms, notify]
  );

  const addCategory = useCallback(
    (cat: Omit<Category, "id" | "productCount">) => {
      setCategories((prev) => [...prev, { ...cat, id: `cat-${Date.now()}`, productCount: 0 }]);
      notify(`Category '${cat.name}' created`);
    },
    [notify]
  );

  const addGRN = useCallback(
    (grnPayload: Omit<GRN, "id" | "grnNumber">) => {
      const grnNumber = `GRN-${new Date().getFullYear()}-${String(grns.length + 1).padStart(3, "0")}`;
      const created: GRN = { ...grnPayload, id: `grn-${Date.now()}`, grnNumber };
      setGrns((prev) => [created, ...prev]);

      setProducts((prev) =>
        prev.map((p) => ({
          ...p,
          variants: p.variants.map((v) => {
            const item = created.items.find((i) => i.variantId === v.id);
            if (!item) return v;
            const newOnHand = v.onHand + item.quantity;
            void syncProductVariantsToVelo(p.id, [
              { variantName: v.name, onHand: newOnHand, costPrice: item.unitCost },
            ]);
            return {
              ...v,
              onHand: newOnHand,
              costPrice: item.unitCost,
              batches: [
                {
                  id: `bat-${Date.now()}`,
                  batchNumber: item.batchNumber,
                  branchId: created.branchId,
                  quantity: item.quantity,
                  unitCost: item.unitCost,
                  receivedDate: created.receivedDate,
                  expiryDate: item.expiryDate,
                  supplierName: created.supplierName,
                },
                ...v.batches,
              ],
            };
          }),
        }))
      );
      notify(`${grnNumber} recorded & synced incremented stock to Velo.ai chatbot`);
    },
    [grns.length, syncProductVariantsToVelo, notify]
  );

  const addCustomerReturn = useCallback(
    (ret: Omit<CustomerReturn, "id" | "returnNumber">) => {
      const returnNumber = `CR-${new Date().getFullYear()}-${String(customerReturns.length + 1).padStart(3, "0")}`;
      setCustomerReturns((prev) => [{ ...ret, id: `cr-${Date.now()}`, returnNumber }, ...prev]);
      if (ret.disposition === "Restock Available") {
        setProducts((prev) =>
          prev.map((p) =>
            p.name === ret.productName
              ? {
                  ...p,
                  variants: p.variants.map((v) => {
                    if (v.name !== ret.variantName) return v;
                    const newOnHand = v.onHand + ret.quantity;
                    void syncProductVariantsToVelo(p.id, [{ variantName: v.name, onHand: newOnHand }]);
                    return { ...v, onHand: newOnHand };
                  }),
                }
              : p
          )
        );
      }
      notify(`Customer Return ${returnNumber} processed (${ret.disposition}) & synced to Velo.ai`);
    },
    [customerReturns.length, syncProductVariantsToVelo, notify]
  );

  const addSupplierReturn = useCallback(
    (ret: Omit<SupplierReturn, "id" | "returnNumber">) => {
      const returnNumber = `SR-${new Date().getFullYear()}-${String(supplierReturns.length + 1).padStart(3, "0")}`;
      setSupplierReturns((prev) => [{ ...ret, id: `sr-${Date.now()}`, returnNumber }, ...prev]);
      setProducts((prev) =>
        prev.map((p) =>
          p.name === ret.productName
            ? {
                ...p,
                variants: p.variants.map((v) => {
                  if (v.name !== ret.variantName) return v;
                  const newOnHand = Math.max(0, v.onHand - ret.quantity);
                  void syncProductVariantsToVelo(p.id, [{ variantName: v.name, onHand: newOnHand }]);
                  return { ...v, onHand: newOnHand };
                }),
              }
            : p
        )
      );
      notify(`Supplier Return ${returnNumber} created & synced stock to Velo.ai`);
    },
    [supplierReturns.length, syncProductVariantsToVelo, notify]
  );

  const addCustomer: OMSContextValue["addCustomer"] = useCallback(
    (payload) => {
      const created: Customer = {
        ...payload,
        id: `cust-${Date.now()}`,
        phone: normalizeSLPhone(payload.phone),
        totalOrders: 0,
        deliveredOrders: 0,
        returnedOrders: 0,
        totalSpent: 0,
      };
      setCustomers((prev) => [created, ...prev]);
      notify(`Customer '${created.name}' added`);
      return created;
    },
    [notify]
  );

  const addSupplier = useCallback(
    (supplier: Omit<Supplier, "id" | "totalPurchased">) => {
      setSuppliers((prev) => [{ ...supplier, id: `sup-${Date.now()}`, totalPurchased: 0 }, ...prev]);
      notify(`Supplier '${supplier.name}' added`);
    },
    [notify]
  );

  const addBankAccount = useCallback(
    (account: Omit<BankAccount, "id">) => {
      setBankAccounts((prev) => [...prev, { ...account, id: `bank-${Date.now()}` }]);
      notify(`Added account '${account.bankName}'`);
    },
    [notify]
  );

  const addExpense = useCallback(
    (expense: Omit<Expense, "id">) => {
      setExpenses((prev) => [{ ...expense, id: `exp-${Date.now()}` }, ...prev]);
      setBankAccounts((prev) =>
        prev.map((b) => (b.id === expense.bankAccountId ? { ...b, balance: b.balance - expense.amount } : b))
      );
      notify(`Expense logged (${expense.category})`);
    },
    [notify]
  );

  const addOtherIncome = useCallback(
    (income: Omit<OtherIncome, "id">) => {
      setOtherIncome((prev) => [{ ...income, id: `inc-${Date.now()}` }, ...prev]);
      setBankAccounts((prev) =>
        prev.map((b) => (b.id === income.bankAccountId ? { ...b, balance: b.balance + income.amount } : b))
      );
      notify(`Income logged (${income.category})`);
    },
    [notify]
  );

  const addCalendarEvent = useCallback(
    (event: Omit<CalendarEvent, "id">) => {
      setCalendarEvents((prev) => [...prev, { ...event, id: `ev-${Date.now()}` }]);
      notify(`Scheduled '${event.title}'`);
    },
    [notify]
  );

  const updateOrganization = useCallback(
    (patch: Partial<Organization>) => {
      setOrganization((prev) => {
        const next = { ...prev, ...patch };
        if (typeof window !== "undefined" && "logoUrl" in patch) {
          try {
            const key = `velo_org_logo:${next.id}`;
            if (next.logoUrl) window.localStorage.setItem(key, next.logoUrl);
            else window.localStorage.removeItem(key);
          } catch {
            // ignore storage quota errors
          }
        }
        return next;
      });
      notify("Company settings saved");
    },
    [notify]
  );

  const addBranch = useCallback(
    (branch: Omit<Branch, "id">) => {
      setBranches((prev) => [...prev, { ...branch, id: `br-${Date.now()}` }]);
      notify(`Branch '${branch.name}' added`);
    },
    [notify]
  );

  const addCourier = useCallback(
    (courier: Omit<CourierPartner, "id">) => {
      const key = (courier.providerKey || courier.name).toLowerCase().replace(/[\s_-]+/g, "");
      // Un-delete if re-adding a previously removed connected courier
      if (typeof window !== "undefined" && organization.id && organization.id !== "org-unlinked") {
        try {
          const raw = window.localStorage.getItem(`velo_oms_ledger:${organization.id}`);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.deletedCourierKeys)) {
              parsed.deletedCourierKeys = parsed.deletedCourierKeys.filter((k: string) => k !== key);
              window.localStorage.setItem(`velo_oms_ledger:${organization.id}`, JSON.stringify(parsed));
            }
          }
        } catch {
          // ignore
        }
      }
      setCouriers((prev) => [...prev, { ...courier, id: `cr-${Date.now()}` }]);
      notify(`Courier rate card '${courier.name}' added — P&L updated`);
    },
    [organization.id, notify]
  );

  const updateCourier = useCallback(
    (updated: CourierPartner) => {
      setCouriers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      notify(`Updated '${updated.name}' rate card — P&L recalculated`);
    },
    [notify]
  );

  const deleteCourier = useCallback(
    (courierId: string) => {
      const target = couriers.find((c) => c.id === courierId);
      if (target && typeof window !== "undefined" && organization.id && organization.id !== "org-unlinked") {
        const key = (target.providerKey || target.name).toLowerCase().replace(/[\s_-]+/g, "");
        try {
          const raw = window.localStorage.getItem(`velo_oms_ledger:${organization.id}`);
          const parsed = raw ? JSON.parse(raw) : {};
          const existing: string[] = Array.isArray(parsed.deletedCourierKeys) ? parsed.deletedCourierKeys : [];
          if (!existing.includes(key)) {
            parsed.deletedCourierKeys = [...existing, key];
            window.localStorage.setItem(`velo_oms_ledger:${organization.id}`, JSON.stringify(parsed));
          }
        } catch {
          // ignore
        }
      }
      setCouriers((prev) => prev.filter((c) => c.id !== courierId));
      notify(`Removed courier rate card${target ? ` '${target.name}'` : ""}`);
    },
    [couriers, organization.id, notify]
  );

  const addStaff = useCallback(
    (member: Omit<StaffMember, "id">) => {
      setStaff((prev) => [...prev, { ...member, id: `st-${Date.now()}` }]);
      notify(`Staff member '${member.name}' added`);
    },
    [notify]
  );

  const connectVelo = useCallback(
    (payload: { email: string; veloUserId: string; workspaceId: string; workspaceName: string }) => {
      setVelo((prev) => ({
        ...prev,
        connected: true,
        email: payload.email,
        veloUserId: payload.veloUserId,
        workspaceId: payload.workspaceId,
        workspaceName: payload.workspaceName,
        lastSyncedAt: new Date().toISOString(),
      }));
      void refreshLiveVeloData(false);
    },
    [refreshLiveVeloData]
  );

  const disconnectVelo = useCallback(() => {
    setVelo((prev) => ({ ...prev, connected: false }));
    setIsLiveVeloConnected(false);
    notify("Disconnected from Velo.ai");
  }, [notify]);

  const toggleVeloStream = useCallback((stream: keyof VeloIntegrationState["streams"]) => {
    setVelo((prev) => ({
      ...prev,
      streams: { ...prev.streams, [stream]: !prev.streams[stream] },
    }));
  }, []);

  const triggerVeloSync = useCallback(
    async (streamLabel: VeloSyncLog["stream"] = "Full Sync") => {
      if (isLiveVeloConnected) {
        await refreshLiveVeloData(false);
        return;
      }
      appendVeloLog({
        stream: streamLabel,
        direction: "Bi-Directional",
        recordsProcessed: 0,
        status: "Warning",
        message: "Sign in with your Velo.ai business account to pull live WhatsApp orders & products.",
      });
      notify("Sign in with your Velo.ai account to sync live data");
    },
    [isLiveVeloConnected, refreshLiveVeloData, appendVeloLog, notify]
  );

  return (
    <OMSContext.Provider
      value={{
        organization,
        branches,
        activeBranchId,
        setActiveBranchId,
        dateRange,
        setDateRange,
        products,
        categories,
        customers,
        orders,
        suppliers,
        grns,
        supplierReturns,
        customerReturns,
        bankAccounts,
        expenses,
        otherIncome,
        calendarEvents,
        velo,
        couriers,
        staff,
        uoms,
        loadingLiveData,
        isLiveVeloConnected,
        refreshLiveVeloData,
        syncLiveCouriers,
        toast,
        notify,
        copilotOpen,
        setCopilotOpen,
        addOrder,
        updateOrderStatus,
        updateOrderPaymentStatus,
        updateOrderTracking,
        updateOrderContactAttempts,
        addOrderComment,
        deleteOrder,
        convertDraftToOrder,
        bulkUpdateOrderStatus,
        bulkAssignCourier,
        bulkReconcileOrders,
        addProduct,
        updateProduct,
        updateVariantStock,
        toggleArchiveProduct,
        deleteProduct,
        bulkChangePrices,
        addUom,
        addCategory,
        addGRN,
        addCustomerReturn,
        addSupplierReturn,
        addCustomer,
        addSupplier,
        addBankAccount,
        addExpense,
        addOtherIncome,
        addCalendarEvent,
        updateOrganization,
        addBranch,
        addCourier,
        updateCourier,
        deleteCourier,
        addStaff,
        connectVelo,
        disconnectVelo,
        toggleVeloStream,
        triggerVeloSync,
      }}
    >
      {children}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-[#0F172A] text-white px-5 py-2.5 rounded-full text-sm font-medium shadow-xl border border-[#1E293B] flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2">
          <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
          {toast}
        </div>
      )}
    </OMSContext.Provider>
  );
}

export function useOMS() {
  const ctx = useContext(OMSContext);
  if (!ctx) throw new Error("useOMS must be used within OMSProvider");
  return ctx;
}
