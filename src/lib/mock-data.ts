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

// Empty by default: populated strictly from the business's connected Velo.ai couriers
// or manually added by the merchant in Settings -> Courier Rate Cards.
export const INITIAL_COURIERS: CourierPartner[] = [];
