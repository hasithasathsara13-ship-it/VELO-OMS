export type OrderStatus =
  | "Pending"
  | "Verified"
  | "Packed"
  | "At Dest. Warehouse"
  | "Assigned to Driver"
  | "Delivered"
  | "Re-Route"
  | "Rescheduled"
  | "Return"
  | "Cancelled";

export type PaymentStatus = "Pending" | "Paid" | "Partial" | "Refunded";
export type OrderSource = "Velo AI" | "Manual" | "Website" | "Phone";
export type StockStatus = "In Stock" | "Low Stock" | "Out of Stock";

export interface Branch {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  phone: string;
  isDefault: boolean;
}

export interface Organization {
  id: string;
  name: string;
  logoUrl?: string;
  brNumber: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  receiptFooter: string;
  plan: "Velo OMS Starter" | "Velo OMS Pro" | "Velo OMS Max";
  monthlyOrderLimit: number;
  monthlyMessageLimit: number;
  messagesSentThisMonth: number;
  subscriptionStatus?: "active" | "expired" | "suspended" | "pending_payment";
  subscriptionExpiresAt?: string | null;
}

export interface ProductBatch {
  id: string;
  batchNumber: string;
  branchId: string;
  quantity: number;
  unitCost: number;
  receivedDate: string;
  expiryDate?: string;
  supplierName: string;
}

export interface ProductVariant {
  id: string;
  sku: string;
  name: string;
  attributes: Record<string, string>;
  costPrice: number;
  sellingPrice: number;
  onHand: number;
  committed: number;
  incoming: number;
  lowStockThreshold: number;
  imageUrl?: string;
  isUnlimitedStock?: boolean;
  batches: ProductBatch[];
}

export interface Product {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  categoryName: string;
  brand: string;
  uom: string;
  imageUrl?: string;
  taxEnabled: boolean;
  syncToVelo: boolean;
  archived: boolean;
  variants: ProductVariant[];
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  productCount: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string; // normalized +947XXXXXXXX
  email?: string;
  address: string;
  city: string;
  district: string;
  totalOrders: number;
  deliveredOrders: number;
  returnedOrders: number;
  totalSpent: number;
  notes?: string;
  syncedWithVelo: boolean;
  veloContactId?: string;
  lastOrderDate?: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  variantName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  total: number;
}

export interface DeliveryComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string; // e.g., "12069"
  branchId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  city: string;
  district: string;
  orderDate: string; // ISO
  deliveryDate: string; // ISO
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  productCost: number;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  paymentMethod: "COD" | "Bank Transfer" | "Card" | "Cash";
  status: OrderStatus;
  source: OrderSource;
  priority: boolean;
  isDraft: boolean;
  isExchange?: boolean;
  handler: string;
  courierPartner: string;
  trackingNo: string;
  contactAttempts: number;
  comments: DeliveryComment[];
  items: OrderItem[];
  notes?: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  paymentTerms: string;
  unpaidBalance: number;
  totalPurchased: number;
}

export interface GRN {
  id: string;
  grnNumber: string;
  branchId: string;
  branchName: string;
  supplierId: string;
  supplierName: string;
  receivedDate: string;
  totalCost: number;
  status: "Received" | "Partial" | "Draft";
  items: {
    productId: string;
    variantId: string;
    productName: string;
    variantName: string;
    quantity: number;
    unitCost: number;
    batchNumber: string;
    expiryDate?: string;
  }[];
  notes?: string;
}

export interface SupplierReturn {
  id: string;
  returnNumber: string;
  supplierName: string;
  branchName: string;
  date: string;
  productName: string;
  variantName: string;
  quantity: number;
  creditAmount: number;
  reason: string;
  status: "Pending" | "Credited";
}

export interface CustomerReturn {
  id: string;
  returnNumber: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  date: string;
  productName: string;
  variantName: string;
  quantity: number;
  disposition: "Restock Available" | "Damaged / Quarantine";
  reason: string;
  status: "Processed" | "Pending Inspection";
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
  balance: number;
  type: "Bank" | "Cash Drawer";
}

export interface Expense {
  id: string;
  date: string;
  category:
    | "Meta / Facebook Ads"
    | "Packaging"
    | "Salaries"
    | "Rent"
    | "Utilities"
    | "Courier Adjustments"
    | "Software & Tools"
    | "Other";
  description: string;
  amount: number;
  bankAccountId: string;
  bankAccountName: string;
  branchId: string;
}

export interface OtherIncome {
  id: string;
  date: string;
  category: "Commission" | "Bank Interest" | "Scrap / Packaging Sale" | "Other";
  description: string;
  amount: number;
  bankAccountId: string;
  bankAccountName: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  type: "Delivery Follow-up" | "Supplier Restock" | "Expense Due" | "General";
  description: string;
  relatedId?: string;
}

export interface VeloSyncLog {
  id: string;
  timestamp: string;
  stream: "Products & Inventory" | "Customers" | "Orders Inbound" | "Status Outbound" | "Full Sync";
  direction: "Inbound" | "Outbound" | "Bi-Directional";
  recordsProcessed: number;
  status: "Success" | "Warning" | "Failed";
  message: string;
}

export interface VeloIntegrationState {
  connected: boolean;
  email: string;
  veloUserId: string;
  workspaceId: string;
  workspaceName: string;
  lastSyncedAt: string;
  streams: {
    productsAndStock: boolean;
    customers: boolean;
    inboundOrders: boolean;
    outboundStatusWhatsApp: boolean;
  };
  logs: VeloSyncLog[];
}

export interface CourierPartner {
  id: string;
  providerKey?: string;
  name: string;
  pricingMode?: "flat" | "zone";
  flatRate?: number;
  colomboRate: number;
  suburbsRate: number;
  outstationRate: number;
  returnFee?: number;
  codFeePercent: number;
  trackingUrlTemplate: string;
  active: boolean;
  connectedFromVelo?: boolean;
  isDefault?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "Admin" | "Manager" | "Sales Handler" | "Packer";
  branchName: string;
  active: boolean;
}
