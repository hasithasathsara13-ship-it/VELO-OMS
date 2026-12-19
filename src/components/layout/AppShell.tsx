"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingBag,
  FileEdit,
  Truck,
  FileText,
  Package,
  Tags,
  Boxes,
  ChevronDown,
  ChevronRight,
  TrendingUp,
  BarChart3,
  Users,
  Building2,
  Landmark,
  CalendarDays,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Calendar,
  MapPin,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Shield,
  LogOut,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { useWorkspace } from "@/lib/workspace-context";
import { cn, formatSLDate } from "@/lib/format";
import { VeloBrainCopilot } from "@/components/copilot/VeloBrainCopilot";
import { OrganizationSwitcher } from "@/components/layout/OrganizationSwitcher";

const PAGE_TITLES: Record<string, { title: string; subtitle?: string }> = {
  "/dashboard": { title: "Dashboard" },
  "/orders": { title: "Orders" },
  "/draft-orders": { title: "Draft Orders", subtitle: "Incomplete orders from Velo.ai WhatsApp chats & calls" },
  "/delivery": { title: "Delivery Management" },
  "/invoices": { title: "Invoices", subtitle: "Choose an order to open a printable, downloadable invoice, receipt, or payment slip (PDF)." },
  "/products": { title: "Products" },
  "/categories": { title: "Categories" },
  "/inventory": { title: "Inventory" },
  "/inventory/stock": { title: "Inventory • Stock" },
  "/inventory/receiving": { title: "Goods Receiving Notes (GRN)" },
  "/inventory/supplier-returns": { title: "Supplier Returns" },
  "/inventory/customer-returns": { title: "Customer Returns (RTO)" },
  "/inventory/expiring-lots": { title: "Expiring Lots" },
  "/profit-and-loss": { title: "Profit and Loss" },
  "/reports": { title: "Reports", subtitle: "Download business reports as Excel files" },
  "/customers": { title: "Customers" },
  "/suppliers": { title: "Suppliers" },
  "/bank-accounts": { title: "Bank Accounts" },
  "/calendar": { title: "Calendar" },
  "/settings": { title: "Settings" },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, signOut } = useWorkspace();
  const {
    organization,
    branches,
    activeBranchId,
    setActiveBranchId,
    dateRange,
    setDateRange,
    orders,
    velo,
    triggerVeloSync,
    setCopilotOpen,
  } = useOMS();

  const [collapsed, setCollapsed] = useState(false);
  const [optimisticPath, setOptimisticPath] = useState<string | null>(null);
  const [inventoryExpanded, setInventoryExpanded] = useState(pathname.startsWith("/inventory"));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Clear optimistic active path as soon as Next.js router pathname catches up
  useEffect(() => {
    setOptimisticPath(null);
    if (pathname.startsWith("/inventory")) {
      setInventoryExpanded(true);
    }
  }, [pathname]);

  const activePath = optimisticPath ?? pathname;

  const nonDraftOrders = orders.filter((o) => !o.isDraft);
  const draftCount = orders.filter((o) => o.isDraft).length;
  const inDeliveryCount = nonDraftOrders.filter((o) =>
    ["Shipped", "Out for Delivery", "Follow-up Needed", "Return Marked"].includes(o.status)
  ).length;
  const newOrderCount = nonDraftOrders.filter((o) => o.status === "New").length;

  const pageMeta = PAGE_TITLES[activePath] || PAGE_TITLES[pathname] || { title: "Velo OMS" };

  const handleQuickSync = async () => {
    setSyncing(true);
    await triggerVeloSync("Full Sync");
    setSyncing(false);
  };

  const navGroups = [
    {
      label: "OPERATIONS",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/orders", label: "Orders", icon: ShoppingBag, badge: newOrderCount > 0 ? newOrderCount : undefined, badgeTone: "brand" },
        { href: "/draft-orders", label: "Draft Orders", icon: FileEdit, badge: draftCount > 0 ? draftCount : undefined, badgeTone: "amber" },
        { href: "/delivery", label: "Delivery", icon: Truck, badge: inDeliveryCount > 0 ? inDeliveryCount : undefined, badgeTone: "neutral" },
        { href: "/invoices", label: "Invoices", icon: FileText },
      ],
    },
    {
      label: "CATALOG & STOCK",
      items: [
        { href: "/products", label: "Products", icon: Package },
        { href: "/categories", label: "Categories", icon: Tags },
      ],
    },
    {
      label: "FINANCE & CRM",
      items: [
        { href: "/profit-and-loss", label: "Profit & Loss", icon: TrendingUp },
        { href: "/reports", label: "Reports", icon: BarChart3 },
        { href: "/customers", label: "Customers", icon: Users },
        { href: "/suppliers", label: "Suppliers", icon: Building2 },
        { href: "/bank-accounts", label: "Bank Accounts", icon: Landmark },
        { href: "/calendar", label: "Calendar", icon: CalendarDays },
      ],
    },
  ];

  const inventorySubItems = [
    { href: "/inventory/stock", label: "Stock" },
    { href: "/inventory/receiving", label: "Receiving (GRN)" },
    { href: "/inventory/supplier-returns", label: "Supplier Returns" },
    { href: "/inventory/customer-returns", label: "Customer Returns" },
    { href: "/inventory/expiring-lots", label: "Expiring Lots" },
  ];

  const usagePercent = Math.min(100, Math.round((nonDraftOrders.length / Math.max(1, organization.monthlyOrderLimit)) * 100));
  const displayName = user?.fullName?.trim() || (user?.email ? user.email.split("@")[0] : "");

  return (
    <div className="min-h-screen flex bg-[#F5F7FB] text-[#0F172A]">
      {/* Cool Alabaster Collapsible Slide Panel Navigation */}
      <aside
        className={cn(
          "sticky top-0 h-screen flex flex-col border-r border-[#E2E8F0] bg-[#F5F7FB] transition-all duration-200 shrink-0 z-30",
          collapsed ? "w-[74px]" : "w-[264px]"
        )}
      >
        {/* Brand Header with Official Velo.ai Icon */}
        <div className="px-4 pt-4 pb-3 flex items-center justify-between">
          <Link
            href="/dashboard"
            prefetch={true}
            onClick={() => setOptimisticPath("/dashboard")}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="h-8 w-8 rounded-xl bg-white border border-[#DBEAFE] flex items-center justify-center shrink-0 shadow-[0_2px_8px_-2px_rgba(37,99,235,0.22)] overflow-hidden p-1">
              <img src="/velo-icon.png" alt="Velo OMS" className="h-full w-full object-contain" />
            </div>
            {!collapsed && (
              <div className="flex items-center gap-1.5 truncate">
                <span className="text-[16px] font-bold tracking-tight text-[#0F172A]">Velo</span>
                <span className="text-[10px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded-md bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
                  OMS
                </span>
              </div>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A] cursor-pointer"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Multi-Organization Switcher at the top of the Slide Panel */}
        <OrganizationSwitcher collapsed={collapsed} />

        {/* Friendly Greeting Block */}
        {!collapsed && (
          <div className="px-5 pt-1 pb-3">
            <h2 className="text-[18px] font-semibold leading-snug text-[#0F172A] truncate">
              {displayName ? `Welcome back, ${displayName}` : "Welcome back"}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 truncate">
              {user?.email || `${organization.name} • ops desk`}
            </p>
          </div>
        )}

        {/* Navigation Groups (Prefetched + Optimistic Active Highlight) */}
        <nav className="flex-1 overflow-y-auto px-3 space-y-5 pb-4">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-3 mb-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#94A3B8] uppercase">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activePath === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={true}
                      onClick={() => setOptimisticPath(item.href)}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center justify-between px-3 py-2.5 rounded-full text-[13.5px] font-medium transition-colors duration-100",
                        active
                          ? "bg-[#2563EB] text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)]"
                          : "text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                      )}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className={cn("w-4 h-4 shrink-0", active ? "text-white" : "text-[#64748B]")} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && item.badge !== undefined && (
                        <span
                          className={cn(
                            "text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums",
                            active
                              ? "bg-white/20 text-white"
                              : item.badgeTone === "brand"
                                ? "bg-[#EFF6FF] text-[#2563EB]"
                                : item.badgeTone === "amber"
                                  ? "bg-[#FFFBEB] text-[#B45309]"
                                  : "bg-[#E2E8F0] text-[#475569]"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}

                {/* Expandable Inventory Sub-Menu inside CATALOG & STOCK */}
                {group.label === "CATALOG & STOCK" && (
                  <div>
                    <button
                      onClick={() => {
                        if (collapsed) setCollapsed(false);
                        setInventoryExpanded((e) => !e);
                      }}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2.5 rounded-full text-[13.5px] font-medium transition-colors duration-100 cursor-pointer",
                        activePath.startsWith("/inventory")
                          ? "bg-[#2563EB] text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)]"
                          : "text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <Boxes className={cn("w-4 h-4 shrink-0", activePath.startsWith("/inventory") ? "text-white" : "text-[#64748B]")} />
                        {!collapsed && <span>Inventory</span>}
                      </span>
                      {!collapsed &&
                        (inventoryExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                        ))}
                    </button>
                    {!collapsed && inventoryExpanded && (
                      <div className="ml-6 mt-1 pl-3 border-l border-[#CBD5E1] space-y-0.5">
                        {inventorySubItems.map((sub) => {
                          const subActive = activePath === sub.href;
                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              prefetch={true}
                              onClick={() => setOptimisticPath(sub.href)}
                              className={cn(
                                "block px-3 py-1.5 rounded-full text-xs font-medium transition-colors duration-100",
                                subActive
                                  ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
                                  : "text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/50"
                              )}
                            >
                              {sub.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Usage Card + Settings + Super Admin + Sign Out */}
        {!collapsed ? (
          <div className="px-3 pb-3 space-y-2 border-t border-[#E2E8F0]/70 pt-2.5">
            <div className="bg-white rounded-[18px] border border-[#E2E8F0] p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span>This month</span>
                <span className="truncate max-w-[120px]">{organization.plan}</span>
              </div>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-xl font-bold text-[#0F172A] tabular-nums">{organization.messagesSentThisMonth}</span>
                <span className="text-[11px] text-[#64748B]">WhatsApp sent</span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-[#EEF2F7] overflow-hidden flex gap-0.5">
                <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${Math.max(18, usagePercent)}%` }} />
                <div className="h-full bg-[#93C5FD] rounded-full" style={{ width: "26%" }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 text-[#64748B]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
                  Orders
                </span>
                <span className="font-semibold text-[#0F172A] tabular-nums">{nonDraftOrders.length} / {organization.monthlyOrderLimit}</span>
              </div>
            </div>

            <div className="space-y-0.5">
              <Link
                href="/settings"
                prefetch={true}
                onClick={() => setOptimisticPath("/settings")}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-full text-[13.5px] font-medium transition-colors duration-100",
                  activePath === "/settings"
                    ? "bg-[#0F172A] text-white"
                    : "text-[#334155] hover:bg-[#E2E8F0]/60 hover:text-[#0F172A]"
                )}
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </Link>

              {user?.isSuperAdmin && (
                <Link
                  href="/velo-admin"
                  prefetch={true}
                  onClick={() => setOptimisticPath("/velo-admin")}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-full text-[13.5px] font-semibold transition-colors duration-100",
                    activePath === "/velo-admin"
                      ? "bg-[#0F172A] text-white"
                      : "bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]"
                  )}
                >
                  <Shield className="w-4 h-4" />
                  <span>Velo OMS Admin Panel</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-full text-[13px] font-medium text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="px-2.5 pb-3 pt-2 border-t border-[#E2E8F0]/70 space-y-1 flex flex-col items-center">
            <Link
              href="/settings"
              prefetch={true}
              onClick={() => setOptimisticPath("/settings")}
              title="Settings"
              className={cn(
                "p-2.5 rounded-full transition-colors",
                activePath === "/settings"
                  ? "bg-[#0F172A] text-white"
                  : "text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
              )}
            >
              <Settings className="w-4 h-4" />
            </Link>
            {user?.isSuperAdmin && (
              <Link
                href="/velo-admin"
                prefetch={true}
                onClick={() => setOptimisticPath("/velo-admin")}
                title="Velo Super Admin"
                className="p-2.5 rounded-full text-[#2563EB] hover:bg-[#EFF6FF] transition-colors"
              >
                <Shield className="w-4 h-4" />
              </Link>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              title="Sign Out"
              className="p-2.5 rounded-full text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 bg-[#F5F7FB]/90 backdrop-blur-md border-b border-[#E2E8F0] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-[24px] font-semibold tracking-tight text-[#0F172A] truncate">
                {pageMeta.title}
              </h1>
              {activePath === "/dashboard" && (
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                  Asia/Colombo (SLST)
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              {pageMeta.subtitle ||
                `Data from ${formatSLDate(dateRange.from)} to ${formatSLDate(dateRange.to)}`}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {user?.isSuperAdmin && (
              <Link
                href="/velo-admin"
                prefetch={true}
                onClick={() => setOptimisticPath("/velo-admin")}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] hover:bg-[#DBEAFE] transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Admin Panel</span>
              </Link>
            )}

            {/* Live Velo.ai Connection Pill */}
            <Link
              href="/settings?tab=velo"
              prefetch={true}
              onClick={() => setOptimisticPath("/settings")}
              className={cn(
                "flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium border transition-colors",
                velo.connected
                  ? "bg-white border-[#E2E8F0] text-[#0F172A] hover:border-[#2563EB]"
                  : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
              )}
            >
              {velo.connected ? (
                <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5" />
              )}
              <span>{velo.connected ? "Velo.ai Synced" : "Velo.ai Offline"}</span>
            </Link>

            <button
              onClick={() => void handleQuickSync()}
              disabled={syncing}
              className="p-2 rounded-full bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
              title="Trigger Velo.ai Two-Way Sync Now"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", syncing && "animate-spin text-[#2563EB]")} />
            </button>

            {/* Branch Switcher (Main BR1) */}
            <div className="relative flex items-center bg-white border border-[#E2E8F0] rounded-full px-3 py-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#2563EB] mr-1.5 shrink-0" />
              <select
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="text-xs font-medium text-[#0F172A] bg-transparent focus:outline-none pr-1 cursor-pointer"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Range Picker Popover */}
            <div className="relative">
              <button
                onClick={() => setShowDatePicker((s) => !s)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-[#E2E8F0] text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                <span className="hidden sm:inline">
                  {formatSLDate(dateRange.from)} – {formatSLDate(dateRange.to)}
                </span>
              </button>
              {showDatePicker && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-[#E2E8F0] shadow-xl p-4 z-40 space-y-3">
                  <div className="text-xs font-semibold text-[#0F172A]">Filter Date Range (SLST)</div>
                  <div className="space-y-2">
                    <label className="block text-[11px] text-[#64748B]">
                      From
                      <input
                        type="date"
                        value={dateRange.from}
                        onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs bg-[#F8FAFC]"
                      />
                    </label>
                    <label className="block text-[11px] text-[#64748B]">
                      To
                      <input
                        type="date"
                        value={dateRange.to}
                        onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs bg-[#F8FAFC]"
                      />
                    </label>
                  </div>
                  <button
                    onClick={() => setShowDatePicker(false)}
                    className="w-full py-2 rounded-full bg-[#0F172A] text-white text-xs font-medium cursor-pointer"
                  >
                    Apply Dates
                  </button>
                </div>
              )}
            </div>

            {/* Quick Velo Brain Button */}
            <button
              onClick={() => setCopilotOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-medium shadow-xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span>Ask Velo Brain</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Surface */}
        <main className="flex-1 px-6 py-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Persistent Trilingual Voice & Text AI Copilot */}
      <VeloBrainCopilot />
    </div>
  );
}
