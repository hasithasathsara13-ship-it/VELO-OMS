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
  Organization,
  OtherIncome,
  Product,
  StaffMember,
  Supplier,
  SupplierReturn,
  VeloIntegrationState,
} from "@/types/oms";

/**
 * Clean non-mock defaults. All live orders, products, categories, customers,
 * and business metadata are loaded dynamically from the signed-in Velo.ai business.
 */
export const INITIAL_ORGANIZATION: Organization = {
  id: "org-unlinked",
  name: "Velo Workspace",
  brNumber: "",
  phone: "",
  email: "",
  address: "",
  city: "Colombo",
  receiptFooter: "Thank you for your business!",
  plan: "Velo OMS Pro",
  monthlyOrderLimit: 2500,
  monthlyMessageLimit: 5000,
  messagesSentThisMonth: 0,
};

export const INITIAL_BRANCHES: Branch[] = [
  {
    id: "br-main",
    name: "Main BR1",
    code: "BR1",
    city: "Colombo",
    address: "Primary Dispatch Warehouse",
    phone: "",
    isDefault: true,
  },
];

export const INITIAL_CATEGORIES: Category[] = [];
export const INITIAL_PRODUCTS: Product[] = [];
export const INITIAL_CUSTOMERS: Customer[] = [];
export const INITIAL_ORDERS: Order[] = [];
export const INITIAL_SUPPLIERS: Supplier[] = [];
export const INITIAL_GRNS: GRN[] = [];
export const INITIAL_SUPPLIER_RETURNS: SupplierReturn[] = [];
export const INITIAL_CUSTOMER_RETURNS: CustomerReturn[] = [];
export const INITIAL_BANK_ACCOUNTS: BankAccount[] = [];
export const INITIAL_EXPENSES: Expense[] = [];
export const INITIAL_OTHER_INCOME: OtherIncome[] = [];
export const INITIAL_CALENDAR_EVENTS: CalendarEvent[] = [];
export const INITIAL_STAFF: StaffMember[] = [];

export const INITIAL_VELO_INTEGRATION: VeloIntegrationState = {
  connected: false,
  email: "",
  veloUserId: "",
  workspaceId: "",
  workspaceName: "",
  lastSyncedAt: "",
  streams: {
    productsAndStock: true,
    customers: true,
    inboundOrders: true,
    outboundStatusWhatsApp: true,
  },
  logs: [],
};

// Official Sri Lankan Courier Partner Registry (matches Velo.ai courierProviders.ts)
export const INITIAL_COURIERS: CourierPartner[] = [
  { id: "cr-koombiyo", name: "Koombiyo", colomboRate: 280, suburbsRate: 340, outstationRate: 400, codFeePercent: 1.25, trackingUrlTemplate: "https://koombiyodelivery.lk/track?id={tracking}", active: true },
  { id: "cr-royal", name: "Royal Express", colomboRate: 300, suburbsRate: 350, outstationRate: 420, codFeePercent: 1.5, trackingUrlTemplate: "https://royalexpress.lk/tracking?waybill={tracking}", active: true },
  { id: "cr-island", name: "IslandXpress", colomboRate: 300, suburbsRate: 350, outstationRate: 420, codFeePercent: 1.5, trackingUrlTemplate: "https://www.islandxpress.lk/tracking.html?trackingNo={tracking}", active: true },
  { id: "cr-citypak", name: "Citypak", colomboRate: 300, suburbsRate: 350, outstationRate: 420, codFeePercent: 1.5, trackingUrlTemplate: "https://citypak.lk/track?waybill={tracking}", active: true },
  { id: "cr-domex", name: "Domex", colomboRate: 300, suburbsRate: 350, outstationRate: 420, codFeePercent: 1.5, trackingUrlTemplate: "https://domex.lk/Track.php?waybill={tracking}", active: true },
  { id: "cr-promptxp", name: "Prompt Xpress", colomboRate: 320, suburbsRate: 360, outstationRate: 420, codFeePercent: 1.5, trackingUrlTemplate: "https://www.promptxpress.lk/track/{tracking}", active: true },
  { id: "cr-pronto", name: "Pronto Lanka", colomboRate: 310, suburbsRate: 360, outstationRate: 420, codFeePercent: 1.5, trackingUrlTemplate: "https://prontolanka.lk/track?waybill={tracking}", active: true },
  { id: "cr-transexpress", name: "Trans Express", colomboRate: 290, suburbsRate: 340, outstationRate: 380, codFeePercent: 1.5, trackingUrlTemplate: "https://transexpress.lk/track?waybill={tracking}", active: true },
  { id: "cr-fardar", name: "Fardar Express", colomboRate: 300, suburbsRate: 350, outstationRate: 410, codFeePercent: 1.5, trackingUrlTemplate: "https://fardarexpress.lk/track?waybill={tracking}", active: true },
  { id: "cr-certis", name: "Certis Lanka", colomboRate: 340, suburbsRate: 390, outstationRate: 450, codFeePercent: 1.5, trackingUrlTemplate: "https://certislanka.com/track?waybill={tracking}", active: true },
  { id: "cr-slpost", name: "SL Post", colomboRate: 250, suburbsRate: 250, outstationRate: 300, codFeePercent: 1.0, trackingUrlTemplate: "https://slpost.gov.lk/track?barcode={tracking}", active: true },
];
