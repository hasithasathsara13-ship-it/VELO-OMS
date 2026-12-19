"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronsUpDown,
  Link2,
  Loader2,
  Lock,
  Mail,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useWorkspace } from "@/lib/workspace-context";
import { useOMS } from "@/lib/store";
import {
  getSubscriptionDisplayStatus,
  type DaysRemainingTone,
  type OrganizationEntitlement,
} from "@/lib/auth-org";
import { cn } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "VA";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function daysBadgeClasses(tone: DaysRemainingTone): string {
  if (tone === "green") return "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]";
  if (tone === "amber") return "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]";
  return "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]";
}

export function OrganizationSwitcher({ collapsed }: { collapsed: boolean }) {
  const {
    organizations,
    activeOrganization,
    activeShopId,
    switchOrganization,
    addLinkedOrganizations,
    switchingOrg,
  } = useWorkspace();
  const { organization: fallbackOrg, notify } = useOMS();

  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"create" | "link">("create");

  // Create New Organization tab state
  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("Colombo");
  const [newPlan, setNewPlan] = useState<"Velo OMS Starter" | "Velo OMS Pro" | "Velo OMS Max">(
    "Velo OMS Pro"
  );
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Link Existing Velo AI Account tab state
  const [linkEmail, setLinkEmail] = useState("");
  const [linkPassword, setLinkPassword] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState("");

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const baseOrg: OrganizationEntitlement = activeOrganization ?? {
    shopId: fallbackOrg.id,
    name: fallbackOrg.name,
    plan: fallbackOrg.plan,
    subscriptionStatus: fallbackOrg.subscriptionStatus ?? "active",
    subscriptionExpiresAt:
      fallbackOrg.subscriptionExpiresAt ?? new Date(Date.now() + 24 * 86_400_000).toISOString(),
    role: "owner",
    linkedMethod: "primary",
    city: fallbackOrg.city,
  };
  const currentOrg: OrganizationEntitlement = {
    ...baseOrg,
    name:
      fallbackOrg.name && fallbackOrg.name !== "Velo Workspace"
        ? fallbackOrg.name
        : baseOrg.name,
  };

  const currentStatus = getSubscriptionDisplayStatus(currentOrg);

  const handleSelectOrg = async (org: OrganizationEntitlement) => {
    setMenuOpen(false);
    if (org.shopId === activeShopId) return;
    await switchOrganization(org.shopId);
    notify(`Switched workspace to ${org.name}`);
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError("");
    setCreating(true);
    try {
      const res = await fetch("/api/organizations/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          city: newCity.trim() || "Colombo",
          plan: newPlan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "Could not create organization");
        setCreating(false);
        return;
      }

      if (data.organization) {
        addLinkedOrganizations([data.organization], data.organization.subscriptionStatus === "active");
      }
      notify(data.message || `Created organization '${newName}'`);
      setNewName("");
      setModalOpen(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Network error creating organization");
    } finally {
      setCreating(false);
    }
  };

  const handleLinkExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError("");
    setLinking(true);
    try {
      const res = await fetch("/api/organizations/link-existing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: linkEmail.trim(),
          password: linkPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLinkError(data.error || "Could not verify Velo AI credentials");
        setLinking(false);
        return;
      }

      if (Array.isArray(data.linkedOrganizations) && data.linkedOrganizations.length > 0) {
        addLinkedOrganizations(data.linkedOrganizations, true);
      }
      notify(data.message || "Linked existing Velo AI account successfully");
      setLinkEmail("");
      setLinkPassword("");
      setModalOpen(false);
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : "Network error linking account");
    } finally {
      setLinking(false);
    }
  };

  return (
    <>
      <div ref={containerRef} className={cn("relative", collapsed ? "px-2.5 pb-2" : "px-3 pb-3")}>
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          title={collapsed ? `${currentOrg.name} (${currentStatus.daysRemaining}d left)` : undefined}
          className={cn(
            "w-full bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#BFDBFE] rounded-[16px] transition-all cursor-pointer shadow-2xs",
            collapsed ? "p-2 flex items-center justify-center" : "p-2.5 flex items-center justify-between gap-2"
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
              {switchingOrg ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : fallbackOrg.logoUrl ? (
                <img
                  src={fallbackOrg.logoUrl}
                  alt={currentOrg.name}
                  className="h-full w-full object-contain bg-white p-0.5"
                />
              ) : (
                getInitials(currentOrg.name)
              )}
            </div>
            {!collapsed && (
              <div className="text-left min-w-0">
                <div className="text-xs font-semibold text-[#0F172A] truncate">
                  {currentOrg.name}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={cn(
                      "inline-flex items-center px-1.5 py-[1px] rounded-full text-[10px] font-semibold border tabular-nums",
                      daysBadgeClasses(currentStatus.tone)
                    )}
                  >
                    {currentStatus.isAccessible
                      ? `${currentStatus.daysRemaining}d left`
                      : currentStatus.label}
                  </span>
                  <span className="text-[10px] text-[#64748B] truncate">
                    {currentOrg.city || "Sri Lanka"}
                  </span>
                </div>
              </div>
            )}
          </div>
          {!collapsed && <ChevronsUpDown className="w-3.5 h-3.5 text-[#64748B] shrink-0" />}
        </button>

        {menuOpen && (
          <div
            className={cn(
              "absolute top-full mt-1.5 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl p-2 z-50 space-y-1",
              collapsed ? "left-2.5 w-64" : "left-3 right-3"
            )}
          >
            <div className="px-2.5 py-1 flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                Organizations ({Math.max(1, organizations.length)})
              </span>
              <span className="text-[10px] text-[#64748B]">shop_id scoped</span>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1">
              {(organizations.length > 0 ? organizations : [currentOrg]).map((org) => {
                const isSelected = org.shopId === currentOrg.shopId;
                const status = getSubscriptionDisplayStatus(org);
                return (
                  <button
                    key={org.shopId}
                    type="button"
                    onClick={() => void handleSelectOrg(org)}
                    className={cn(
                      "w-full text-left px-2.5 py-2 rounded-xl transition-colors flex items-center justify-between gap-2 cursor-pointer",
                      isSelected
                        ? "bg-[#EFF6FF] text-[#0F172A]"
                        : "hover:bg-[#F8FAFC] text-[#334155]"
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{org.name}</span>
                        {org.linkedMethod === "credential_link" && (
                          <Link2 className="w-3 h-3 text-[#2563EB] shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={cn(
                            "text-[10px] font-semibold px-1.5 py-[1px] rounded-full border tabular-nums",
                            daysBadgeClasses(status.tone)
                          )}
                        >
                          {status.isAccessible ? `${status.daysRemaining}d left` : status.label}
                        </span>
                        <span className="text-[10px] text-[#64748B] truncate">{org.plan}</span>
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-1.5 mt-1 border-t border-[#EEF2F7]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setCreateError("");
                  setLinkError("");
                  setModalOpen(true);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Organization</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2-Tab Add / Link Organization Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Organization to Your Workspace"
        subtitle="Create a new business store or link an existing separate Velo AI account under your current login."
        maxWidth="max-w-lg"
      >
        <div className="space-y-5">
          {/* Modal Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-full bg-[#F1F5F9] border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => {
                setModalTab("create");
                setCreateError("");
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer",
                modalTab === "create"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Create New Organization</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setModalTab("link");
                setLinkError("");
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer",
                modalTab === "link"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Link Existing Velo Account</span>
            </button>
          </div>

          {modalTab === "create" ? (
            <form onSubmit={(e) => void handleCreateOrg(e)} className="space-y-4">
              {createError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Business / Organization Name
                </label>
                <Input
                  required
                  placeholder="e.g., Ceylon Craft Apparel"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Primary City
                  </label>
                  <Input
                    placeholder="Colombo"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Plan Tier
                  </label>
                  <Select
                    value={newPlan}
                    onChange={(e) =>
                      setNewPlan(
                        e.target.value as "Velo OMS Starter" | "Velo OMS Pro" | "Velo OMS Max"
                      )
                    }
                  >
                    <option value="Velo OMS Starter">Velo OMS Starter</option>
                    <option value="Velo OMS Pro">Velo OMS Pro</option>
                    <option value="Velo OMS Max">Velo OMS Max</option>
                  </Select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B] flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <span>
                  New organizations are created under your login with Pending Payment status until
                  activated by Velo AI billing (Super Admins activate immediately).
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={creating || !newName.trim()}>
                  {creating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Organization</span>
                  )}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={(e) => void handleLinkExisting(e)} className="space-y-4">
              {linkError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{linkError}</span>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E40AF] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <span>
                  Already own a 2nd or 3rd separate Velo AI store account? Enter its email &
                  password below to merge all its businesses into your Organization Switcher. Your
                  current login session stays untouched.
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Existing Velo Account Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input
                    type="email"
                    required
                    placeholder="secondstore@business.lk"
                    value={linkEmail}
                    onChange={(e) => setLinkEmail(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Existing Velo Account Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input
                    type="password"
                    required
                    placeholder="Enter that account's password"
                    value={linkPassword}
                    onChange={(e) => setLinkPassword(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={linking || !linkEmail.trim() || !linkPassword}
                >
                  {linking ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying & Linking...</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-4 h-4" />
                      <span>Link Existing Account</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </>
  );
}
