"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  Loader2,
  LogOut,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  UserPlus,
  Users,
} from "lucide-react";
import { useWorkspace } from "@/lib/workspace-context";
import {
  calculateDaysRemaining,
  type DaysRemainingTone,
  type SubscriptionDisplayBadge,
} from "@/lib/auth-org";
import type { AdminAccountRecord } from "@/lib/velo-admin-demo-store";
import { cn, formatSLDate } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";

type FilterStatus = "All" | "Active" | "Expiring Soon" | "Expired" | "Suspended";

function statusBadgeStyle(label: SubscriptionDisplayBadge): string {
  switch (label) {
    case "Active":
      return "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]";
    case "Expiring Soon":
      return "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]";
    case "Pending Payment":
      return "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]";
    case "Suspended":
      return "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]";
    case "Expired":
    default:
      return "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]";
  }
}

function daysPillStyle(daysRemaining: number, tone: DaysRemainingTone): string {
  if (daysRemaining <= 0 || tone === "red") {
    return "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]";
  }
  if (daysRemaining <= 7 || tone === "amber") {
    return "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]";
  }
  return "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]";
}

function formatProviderLabel(provider: string): string {
  if (provider === "google") return "Google";
  if (provider === "email") return "Email/Pass";
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}

export default function VeloSuperAdminPage() {
  const { user, loading: workspaceLoading, refreshWorkspace, signOut } = useWorkspace();

  const [accounts, setAccounts] = useState<AdminAccountRecord[]>([]);
  const [mode, setMode] = useState<"live" | "demo">("demo");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("All");
  const [busyShopId, setBusyShopId] = useState<string | null>(null);

  // Provision Paid Customer Modal
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provEmail, setProvEmail] = useState("");
  const [provPassword, setProvPassword] = useState("");
  const [provBusiness, setProvBusiness] = useState("");
  const [provCity, setProvCity] = useState("Colombo");
  const [provPlan, setProvPlan] = useState("Velo OMS Pro");
  const [provDuration, setProvDuration] = useState<number>(30);
  const [provisioning, setProvisioning] = useState(false);
  const [provError, setProvError] = useState("");

  // Custom Expiry Date Modal
  const [customTarget, setCustomTarget] = useState<AdminAccountRecord | null>(null);
  const [customDate, setCustomDate] = useState("");
  const [savingCustom, setSavingCustom] = useState(false);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/velo-admin/accounts", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to load accounts");
        setLoading(false);
        return;
      }
      setMode(data.mode === "live" ? "live" : "demo");
      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error loading accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const handleQuickSubscriptionAction = async (
    account: AdminAccountRecord,
    payload:
      | { action: "extend"; days: number }
      | { action: "set_status"; status: "active" | "suspended" }
      | { action: "set_expiry"; expiresAt: string }
  ) => {
    setBusyShopId(account.shopId);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/velo-admin/subscriptions/${encodeURIComponent(account.shopId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not update subscription");
        return;
      }

      if (payload.action === "extend") {
        notify(`Extended ${account.name} by +${payload.days} days`);
      } else if (payload.action === "set_status") {
        notify(
          payload.status === "suspended"
            ? `Suspended access for ${account.name}`
            : `Activated access for ${account.name}`
        );
      } else {
        notify(`Updated custom expiry date for ${account.name}`);
      }

      await loadAccounts();
      await refreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Subscription update failed");
    } finally {
      setBusyShopId(null);
    }
  };

  const handleProvisionCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setProvError("");
    setProvisioning(true);
    try {
      const res = await fetch("/api/velo-admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: provEmail.trim(),
          password: provPassword.trim() || undefined,
          businessName: provBusiness.trim(),
          city: provCity.trim() || "Colombo",
          plan: provPlan,
          durationDays: Number(provDuration),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProvError(data.error || "Could not provision customer");
        setProvisioning(false);
        return;
      }

      notify(data.message || `Provisioned ${provBusiness}`);
      setProvEmail("");
      setProvPassword("");
      setProvBusiness("");
      setProvDuration(30);
      setProvisionOpen(false);
      await loadAccounts();
    } catch (err) {
      setProvError(err instanceof Error ? err.message : "Network error provisioning customer");
    } finally {
      setProvisioning(false);
    }
  };

  const handleSaveCustomExpiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTarget || !customDate) return;
    setSavingCustom(true);
    // Set end-of-day UTC for selected calendar date
    const iso = new Date(`${customDate}T23:59:59.000Z`).toISOString();
    await handleQuickSubscriptionAction(customTarget, {
      action: "set_expiry",
      expiresAt: iso,
    });
    setSavingCustom(false);
    setCustomTarget(null);
    setCustomDate("");
  };

  const kpis = useMemo(() => {
    const total = accounts.length;
    const active = accounts.filter((a) => a.displayStatus === "Active").length;
    const expiringSoon = accounts.filter((a) => a.displayStatus === "Expiring Soon").length;
    const gated = accounts.filter(
      (a) =>
        a.displayStatus === "Expired" ||
        a.displayStatus === "Suspended" ||
        a.displayStatus === "Pending Payment"
    ).length;
    return { total, active, expiringSoon, gated };
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (statusFilter !== "All" && acc.displayStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        acc.name.toLowerCase().includes(q) ||
        acc.shopId.toLowerCase().includes(q) ||
        acc.plan.toLowerCase().includes(q) ||
        acc.ownerEmails.some((e) => e.toLowerCase().includes(q))
      );
    });
  }, [accounts, search, statusFilter]);

  if (!workspaceLoading && user && !user.isSuperAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F5F7FB]">
        <div className="velo-card p-8 max-w-md text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6 text-[#DC2626]" />
          </div>
          <h1 className="text-xl font-bold text-[#0F172A]">Super Admin Access Required</h1>
          <p className="text-sm text-[#64748B]">
            Your account does not have Velo Super Admin permissions to manage platform subscriptions.
          </p>
          <Link href="/dashboard">
            <Button variant="primary">Return to Merchant Dashboard</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-[#0F172A]">
      {/* Top Executive Admin Bar */}
      <header className="sticky top-0 z-20 bg-[#F5F7FB]/90 backdrop-blur-md border-b border-[#E2E8F0] px-6 py-4">
        <div className="max-w-[1480px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              prefetch={true}
              className="p-2 rounded-full bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:border-[#BFDBFE] transition-colors"
              title="Back to Merchant Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="h-10 w-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shadow-sm">
              <Shield className="w-5 h-5 text-[#60A5FA]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                  Velo OMS Admin Panel
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                  {mode === "live" ? "Live Supabase" : "Admin Session"}
                </span>
                {user?.email && (
                  <span className="text-[11px] font-medium text-[#64748B]">{user.email}</span>
                )}
              </div>
              <p className="text-xs text-[#64748B]">
                Manage paid customer provisioning, subscriptions, and exact days remaining across all
                organizations.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link href="/dashboard" prefetch={true}>
              <Button variant="secondary" size="sm">
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Merchant OMS</span>
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={() => void loadAccounts()} disabled={loading}>
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>Refresh</span>
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setProvError("");
                setProvisionOpen(true);
              }}
            >
              <UserPlus className="w-4 h-4" />
              <span>Provision Paid Customer</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void signOut()} title="Sign Out">
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-[1480px] mx-auto px-6 py-6 space-y-6">
        {errorMsg && (
          <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="velo-card p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              <span>Total Organizations</span>
              <Building2 className="w-4 h-4 text-[#2563EB]" />
            </div>
            <div className="mt-2.5 text-3xl font-bold tabular-nums text-[#0F172A]">{kpis.total}</div>
            <p className="text-xs text-[#64748B] mt-1">All tenant-scoped shops</p>
          </div>

          <div className="velo-card p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              <span>Active (&gt;7 Days)</span>
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
            </div>
            <div className="mt-2.5 text-3xl font-bold tabular-nums text-[#047857]">{kpis.active}</div>
            <p className="text-xs text-[#64748B] mt-1">Healthy paid subscriptions</p>
          </div>

          <div className="velo-card p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              <span>Expiring Soon (1–7d)</span>
              <Clock className="w-4 h-4 text-[#F59E0B]" />
            </div>
            <div className="mt-2.5 text-3xl font-bold tabular-nums text-[#B45309]">
              {kpis.expiringSoon}
            </div>
            <p className="text-xs text-[#64748B] mt-1">Send renewal reminder</p>
          </div>

          <div className="velo-card p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              <span>Expired / Suspended</span>
              <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
            </div>
            <div className="mt-2.5 text-3xl font-bold tabular-nums text-[#B91C1C]">{kpis.gated}</div>
            <p className="text-xs text-[#64748B] mt-1">Middleware gated to renewal page</p>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="velo-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search business, owner email, shop_id, or plan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(["All", "Active", "Expiring Soon", "Expired", "Suspended"] as FilterStatus[]).map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStatusFilter(f)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer",
                    statusFilter === f
                      ? "bg-[#2563EB] text-white shadow-xs"
                      : "bg-[#F8FAFC] text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] border border-[#E2E8F0]"
                  )}
                >
                  {f}
                </button>
              )
            )}
          </div>
        </div>

        {/* Accounts & Subscriptions Table */}
        <div className="velo-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EEF2F7] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3.5 px-5">Business / Organization</th>
                  <th className="py-3.5 px-4">Owner Email(s) & Auth</th>
                  <th className="py-3.5 px-4">Plan</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Expiry Date</th>
                  <th className="py-3.5 px-4">Days Remaining</th>
                  <th className="py-3.5 px-5 text-right">1-Click Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7] text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#64748B]">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#2563EB]" />
                      Loading customer accounts...
                    </td>
                  </tr>
                ) : filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-[#64748B]">
                      No matching organizations found.
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((acc) => {
                    const isBusy = busyShopId === acc.shopId;
                    const exactDays = calculateDaysRemaining(acc.subscriptionExpiresAt);
                    const isSuspended = acc.subscriptionStatus === "suspended";

                    return (
                      <tr key={acc.shopId} className="hover:bg-[#F8FAFC]/80 transition-colors">
                        <td className="py-4 px-5">
                          <div className="font-semibold text-[#0F172A]">{acc.name}</div>
                          <div className="text-[11px] text-[#64748B] mt-0.5 flex items-center gap-2">
                            <span className="font-mono">{acc.shopId.slice(0, 18)}</span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              {acc.memberCount}
                            </span>
                          </div>
                        </td>

                        <td className="py-4 px-4">
                          <div className="space-y-0.5">
                            {acc.ownerEmails.map((email) => (
                              <div key={email} className="text-xs font-medium text-[#0F172A]">
                                {email}
                              </div>
                            ))}
                          </div>
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            {acc.providers.map((p) => (
                              <span
                                key={p}
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]"
                              >
                                {formatProviderLabel(p)}
                              </span>
                            ))}
                          </div>
                        </td>

                        <td className="py-4 px-4">
                          <span className="text-xs font-semibold text-[#334155]">{acc.plan}</span>
                        </td>

                        <td className="py-4 px-4">
                          <span
                            className={cn(
                              "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap",
                              statusBadgeStyle(acc.displayStatus)
                            )}
                          >
                            {acc.displayStatus}
                          </span>
                        </td>

                        <td className="py-4 px-4 text-xs text-[#334155] whitespace-nowrap tabular-nums">
                          {acc.subscriptionExpiresAt ? formatSLDate(acc.subscriptionExpiresAt) : "—"}
                        </td>

                        <td className="py-4 px-4">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border tabular-nums whitespace-nowrap",
                              daysPillStyle(exactDays, acc.tone)
                            )}
                          >
                            {exactDays} {exactDays === 1 ? "day" : "days"} left
                          </span>
                        </td>

                        <td className="py-4 px-5">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleQuickSubscriptionAction(acc, {
                                  action: "extend",
                                  days: 30,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] border border-[#BFDBFE] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              +30 Days
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleQuickSubscriptionAction(acc, {
                                  action: "extend",
                                  days: 7,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-full text-xs font-semibold bg-white text-[#334155] hover:bg-[#F8FAFC] border border-[#E2E8F0] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              +7 Days
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setCustomTarget(acc);
                                setCustomDate(
                                  acc.subscriptionExpiresAt
                                    ? acc.subscriptionExpiresAt.slice(0, 10)
                                    : new Date(Date.now() + 30 * 86_400_000)
                                        .toISOString()
                                        .slice(0, 10)
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-white text-[#334155] hover:bg-[#F8FAFC] border border-[#E2E8F0] transition-colors cursor-pointer disabled:opacity-50"
                              title="Set Custom Expiry Date"
                            >
                              <CalendarClock className="w-3.5 h-3.5" />
                              <span>Date</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleQuickSubscriptionAction(acc, {
                                  action: "set_status",
                                  status: isSuspended ? "active" : "suspended",
                                })
                              }
                              className={cn(
                                "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50",
                                isSuspended
                                  ? "bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] border-[#A7F3D0]"
                                  : "bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] border-[#FECACA]"
                              )}
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isSuspended ? (
                                <PlayCircle className="w-3.5 h-3.5" />
                              ) : (
                                <PauseCircle className="w-3.5 h-3.5" />
                              )}
                              <span>{isSuspended ? "Activate" : "Suspend"}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Provision New Paid Customer Modal */}
      <Modal
        open={provisionOpen}
        onClose={() => setProvisionOpen(false)}
        title="Provision New Paid Customer"
        subtitle="Creates or links the Supabase Auth user, initializes the organization, and grants active subscription access."
        maxWidth="max-w-lg"
      >
        <form onSubmit={(e) => void handleProvisionCustomer(e)} className="space-y-4">
          {provError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{provError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Customer Email *
            </label>
            <Input
              type="email"
              required
              placeholder="founder@brand.lk"
              value={provEmail}
              onChange={(e) => setProvEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Initial Password{" "}
              <span className="text-[#94A3B8] font-normal">
                (Optional if customer will sign in with Google)
              </span>
            </label>
            <Input
              type="password"
              placeholder="Leave blank for Google Sign-In only"
              value={provPassword}
              onChange={(e) => setProvPassword(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Business / Organization Name *
              </label>
              <Input
                required
                placeholder="Ceylon Modern Living"
                value={provBusiness}
                onChange={(e) => setProvBusiness(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">City</label>
              <Input
                placeholder="Colombo"
                value={provCity}
                onChange={(e) => setProvCity(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">Plan Tier</label>
              <Select value={provPlan} onChange={(e) => setProvPlan(e.target.value)}>
                <option value="Velo OMS Starter">Velo OMS Starter</option>
                <option value="Velo OMS Pro">Velo OMS Pro</option>
                <option value="Velo OMS Max">Velo OMS Max</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Access Duration (Days) *
              </label>
              <Input
                type="number"
                min={1}
                max={3650}
                required
                value={provDuration}
                onChange={(e) => setProvDuration(Number(e.target.value))}
              />
            </div>
          </div>

          {/* Quick Duration Presets */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[#64748B]">Quick presets:</span>
            {[30, 90, 180, 365].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setProvDuration(days)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer",
                  provDuration === days
                    ? "bg-[#2563EB] text-white border-[#2563EB]"
                    : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:bg-[#EFF6FF]"
                )}
              >
                {days}d
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setProvisionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={provisioning}>
              {provisioning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Provisioning...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Provision Account</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Set Custom Expiry Date Modal */}
      <Modal
        open={Boolean(customTarget)}
        onClose={() => setCustomTarget(null)}
        title="Set Custom Subscription Expiry"
        subtitle={customTarget ? `Update exact expiry date for ${customTarget.name}` : undefined}
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleSaveCustomExpiry(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              New Expiry Date
            </label>
            <Input
              type="date"
              required
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setCustomTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingCustom || !customDate}>
              {savingCustom ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Expiry Date</span>
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-[#0F172A] text-white px-5 py-2.5 rounded-full text-sm font-medium shadow-xl border border-[#1E293B] flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
          {toast}
        </div>
      )}
    </div>
  );
}
