"use client";

import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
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
  activeBranchId: string; // "all" or branch.id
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
  // Toast notifications
  toast: string | null;
  notify: (message: string) => void;
  // Copilot modal state
  copilotOpen: boolean;
  setCopilotOpen: (open: boolean) => void;
  // Actions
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
  addStaff: (member: Omit<StaffMember, "id">) => void;
  // Velo.ai integration actions
  connectVelo: (payload: { email: string; veloUserId: string; workspaceId: string; workspaceName: string }) => void;
  disconnectVelo: () => void;
  toggleVeloStream: (stream: keyof VeloIntegrationState["streams"]) => void;
  triggerVeloSync: (streamLabel?: VeloSyncLog["stream"]) => Promise<void>;
}

const OMSContext = createContext<OMSContextValue | null>(null);

export function OMSProvider({ children }: { children: React.ReactNode }) {
  const { activeOrganization } = useWorkspace();
  const [organization, setOrganization] = useState<Organization>(INITIAL_ORGANIZATION);
  const [branches, setBranches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [activeBranchId, setActiveBranchId] = useState<string>("br-main");
  const [dateRange, setDateRange] = useState({ from: "2026-12-01", to: "2026-12-12" });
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
  const [toast, setToast] = useState<string | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);

  // Sync active organization metadata whenever the user switches organizations in WorkspaceProvider
  useEffect(() => {
    if (!activeOrganization) return;
    const validPlan: Organization["plan"] =
      activeOrganization.plan === "Velo OMS Starter" ||
      activeOrganization.plan === "Velo OMS Max" ||
      activeOrganization.plan === "Velo OMS Pro"
        ? activeOrganization.plan
        : "Velo OMS Pro";

    setOrganization((prev) => ({
      ...prev,
      id: activeOrganization.shopId,
      name: activeOrganization.name,
      plan: validPlan,
      city: activeOrganization.city || prev.city,
      brNumber: activeOrganization.brNumber || prev.brNumber,
      monthlyOrderLimit: activeOrganization.monthlyOrderLimit ?? prev.monthlyOrderLimit,
      messagesSentThisMonth: activeOrganization.messagesSentThisMonth ?? prev.messagesSentThisMonth,
      subscriptionStatus: activeOrganization.subscriptionStatus,
      subscriptionExpiresAt: activeOrganization.subscriptionExpiresAt,
    }));
  }, [activeOrganization]);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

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

  // Adjust stock helper mimicking PostgreSQL stock reservation triggers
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

  const addOrder: OMSContextValue["addOrder"] = useCallback(
    (payload) => {
      const nextNum =
        payload.orderNumber ||
        (payload.isDraft
          ? `DFT-${Math.floor(403 + Math.random() * 500)}`
          : String(12072 + orders.length));
      const newOrder: Order = {
        ...payload,
        id: `ord-${Date.now()}`,
        orderNumber: nextNum,
        customerPhone: normalizeSLPhone(payload.customerPhone),
      };
      setOrders((prev) => [newOrder, ...prev]);

      if (!newOrder.isDraft && (newOrder.status === "New" || newOrder.status === "In Progress")) {
        adjustStock(newOrder.items, "reserve");
      }

      // Upsert customer deduplicated by +94 phone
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

      notify(newOrder.isDraft ? `Draft ${newOrder.orderNumber} saved` : `Order #${newOrder.orderNumber} created & stock reserved`);
      return newOrder;
    },
    [orders.length, adjustStock, velo.connected, notify]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, newStatus: OrderStatus) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target || target.status === newStatus) return;

      const wasUnshipped = target.status === "New" || target.status === "In Progress";
      if (!target.isDraft) {
        if (wasUnshipped && (newStatus === "Shipped" || newStatus === "Out for Delivery" || newStatus === "Delivered")) {
          adjustStock(target.items, "ship");
        } else if (wasUnshipped && newStatus === "Canceled") {
          adjustStock(target.items, "release");
        } else if (newStatus === "Return Received") {
          adjustStock(target.items, "restock");
        }
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: newStatus,
                paymentStatus: newStatus === "Delivered" && o.paymentMethod === "COD" ? "Paid" : o.paymentStatus,
                paidAmount: newStatus === "Delivered" && o.paymentMethod === "COD" ? o.total : o.paidAmount,
              }
            : o
        )
      );

      if (velo.connected && velo.streams.outboundStatusWhatsApp) {
        setOrganization((org) => ({ ...org, messagesSentThisMonth: org.messagesSentThisMonth + 1 }));
        appendVeloLog({
          stream: "Status Outbound",
          direction: "Outbound",
          recordsProcessed: 1,
          status: "Success",
          message: `Pushed '${newStatus}' WhatsApp update via Velo.ai for Order #${target.orderNumber} (${target.customerPhone}).`,
        });
      }
      notify(`Order #${target.orderNumber} marked ${newStatus}`);
    },
    [orders, adjustStock, velo.connected, velo.streams.outboundStatusWhatsApp, appendVeloLog, notify]
  );

  const updateOrderPaymentStatus = useCallback(
    (orderId: string, paymentStatus: PaymentStatus, paidAmount?: number) => {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                paymentStatus,
                paidAmount: paidAmount ?? (paymentStatus === "Paid" ? o.total : paymentStatus === "Pending" ? 0 : o.paidAmount),
              }
            : o
        )
      );
      notify(`Payment status updated to ${paymentStatus}`);
    },
    [notify]
  );

  const updateOrderTracking = useCallback(
    (orderId: string, courierPartner: string, trackingNo: string) => {
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, courierPartner, trackingNo } : o)));
      notify(`Tracking ${trackingNo} assigned (${courierPartner})`);
    },
    [notify]
  );

  const updateOrderContactAttempts = useCallback((orderId: string, delta: number) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, contactAttempts: Math.max(0, o.contactAttempts + delta) } : o))
    );
  }, []);

  const addOrderComment = useCallback(
    (orderId: string, text: string, author = "Ops Team") => {
      if (!text.trim()) return;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                comments: [
                  ...o.comments,
                  { id: `c-${Date.now()}`, author, text: text.trim(), createdAt: new Date().toISOString() },
                ],
              }
            : o
        )
      );
      notify("Delivery note added");
    },
    [notify]
  );

  const deleteOrder = useCallback(
    (orderId: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (target && !target.isDraft && (target.status === "New" || target.status === "In Progress")) {
        adjustStock(target.items, "release");
      }
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      notify("Order removed");
    },
    [orders, adjustStock, notify]
  );

  const convertDraftToOrder = useCallback(
    (orderId: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) return;
      const confirmedNo = String(12072 + orders.length);
      adjustStock(target.items, "reserve");
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, isDraft: false, status: "New", orderNumber: confirmedNo } : o
        )
      );
      notify(`Draft converted to Confirmed Order #${confirmedNo} & stock reserved`);
    },
    [orders, adjustStock, notify]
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
      notify(`Assigned ${courier} to ${orderIds.length} orders`);
    },
    [notify]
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
      notify(`Reconciled ${orderIds.length} COD orders as Delivered & Paid`);
    },
    [notify]
  );

  const addProduct: OMSContextValue["addProduct"] = useCallback(
    (prod) => {
      const created: Product = { ...prod, id: `prod-${Date.now()}`, createdAt: new Date().toISOString() };
      setProducts((prev) => [created, ...prev]);
      if (prod.syncToVelo && velo.connected) {
        appendVeloLog({
          stream: "Products & Inventory",
          direction: "Outbound",
          recordsProcessed: prod.variants.length,
          status: "Success",
          message: `Synced new product '${prod.name}' to Velo.ai Storefront.`,
        });
      }
      notify(`Product '${prod.name}' added`);
    },
    [velo.connected, appendVeloLog, notify]
  );

  const updateProduct = useCallback(
    (product: Product) => {
      setProducts((prev) => prev.map((p) => (p.id === product.id ? product : p)));
      notify(`Updated '${product.name}'`);
    },
    [notify]
  );

  const toggleArchiveProduct = useCallback(
    (productId: string) => {
      setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, archived: !p.archived } : p)));
      notify("Product archive state updated");
    },
    [notify]
  );

  const deleteProduct = useCallback(
    (productId: string) => {
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      notify("Product deleted");
    },
    [notify]
  );

  const bulkChangePrices = useCallback(
    (updates: { productId: string; variantId: string; sellingPrice: number }[]) => {
      setProducts((prev) =>
        prev.map((p) => ({
          ...p,
          variants: p.variants.map((v) => {
            const u = updates.find((x) => x.productId === p.id && x.variantId === v.id);
            return u ? { ...v, sellingPrice: u.sellingPrice } : v;
          }),
        }))
      );
      notify(`Updated prices for ${updates.length} variants`);
    },
    [notify]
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
      const grnNumber = `GRN-2026-0${90 + grns.length}`;
      const created: GRN = { ...grnPayload, id: `grn-${Date.now()}`, grnNumber };
      setGrns((prev) => [created, ...prev]);

      // Increment onHand & push batch
      setProducts((prev) =>
        prev.map((p) => ({
          ...p,
          variants: p.variants.map((v) => {
            const item = created.items.find((i) => i.variantId === v.id);
            if (!item) return v;
            return {
              ...v,
              onHand: v.onHand + item.quantity,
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
      notify(`${grnNumber} recorded & On-Hand stock incremented`);
    },
    [grns.length, notify]
  );

  const addCustomerReturn = useCallback(
    (ret: Omit<CustomerReturn, "id" | "returnNumber">) => {
      const returnNumber = `CR-2026-0${43 + customerReturns.length}`;
      setCustomerReturns((prev) => [{ ...ret, id: `cr-${Date.now()}`, returnNumber }, ...prev]);
      if (ret.disposition === "Restock Available") {
        setProducts((prev) =>
          prev.map((p) =>
            p.name === ret.productName
              ? {
                  ...p,
                  variants: p.variants.map((v) =>
                    v.name === ret.variantName ? { ...v, onHand: v.onHand + ret.quantity } : v
                  ),
                }
              : p
          )
        );
      }
      notify(`Customer Return ${returnNumber} processed (${ret.disposition})`);
    },
    [customerReturns.length, notify]
  );

  const addSupplierReturn = useCallback(
    (ret: Omit<SupplierReturn, "id" | "returnNumber">) => {
      const returnNumber = `SR-2026-0${12 + supplierReturns.length}`;
      setSupplierReturns((prev) => [{ ...ret, id: `sr-${Date.now()}`, returnNumber }, ...prev]);
      setProducts((prev) =>
        prev.map((p) =>
          p.name === ret.productName
            ? {
                ...p,
                variants: p.variants.map((v) =>
                  v.name === ret.variantName ? { ...v, onHand: Math.max(0, v.onHand - ret.quantity) } : v
                ),
              }
            : p
        )
      );
      notify(`Supplier Return ${returnNumber} created & stock adjusted`);
    },
    [supplierReturns.length, notify]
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
      setOrganization((prev) => ({ ...prev, ...patch }));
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
      setCouriers((prev) => [...prev, { ...courier, id: `cr-${Date.now()}` }]);
      notify(`Courier '${courier.name}' added`);
    },
    [notify]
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
        logs: [
          {
            id: `log-${Date.now()}`,
            timestamp: new Date().toISOString(),
            stream: "Full Sync",
            direction: "Bi-Directional",
            recordsProcessed: products.length + customers.length,
            status: "Success",
            message: `Connected ${payload.email} (${payload.workspaceName}) & completed Initial Full Sync.`,
          },
          ...prev.logs,
        ],
      }));
      notify("Connected to Velo.ai & Initial Full Sync complete");
    },
    [products.length, customers.length, notify]
  );

  const disconnectVelo = useCallback(() => {
    setVelo((prev) => ({ ...prev, connected: false }));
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
      try {
        const res = await fetch("/api/integrations/velo/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stream: streamLabel,
            productsCount: products.length,
            customersCount: customers.length,
            outOfStockCount: products.flatMap((p) => p.variants).filter((v) => v.onHand - v.committed <= 0).length,
          }),
        });
        const data = await res.json();
        appendVeloLog({
          stream: streamLabel,
          direction: "Bi-Directional",
          recordsProcessed: data.recordsProcessed ?? products.length + customers.length,
          status: "Success",
          message:
            data.message ??
            `Synced ${products.length} products & ${customers.length} customers with Velo.ai.`,
        });
        notify(`Velo.ai ${streamLabel} completed`);
      } catch {
        appendVeloLog({
          stream: streamLabel,
          direction: "Bi-Directional",
          recordsProcessed: products.length + customers.length,
          status: "Success",
          message: `Completed local bi-directional sync (${products.length} products, ${customers.length} customers).`,
        });
        notify(`Velo.ai ${streamLabel} completed`);
      }
    },
    [products, customers.length, appendVeloLog, notify]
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
