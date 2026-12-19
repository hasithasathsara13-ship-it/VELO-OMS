"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  RefreshCw,
  CheckCircle2,
  Link2,
  Unlink,
  Building2,
  MapPin,
  Users,
  Truck,
  ShieldCheck,
  Loader2,
  Plus,
  Upload,
  Trash2,
  Image as ImageIcon,
} from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatLKR, formatSLDateTime } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";
import type { StaffMember } from "@/types/oms";

type SettingsTab = "velo" | "company" | "branches" | "staff" | "couriers";

function SettingsContent() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as SettingsTab) || "velo";

  const {
    organization,
    branches,
    staff,
    couriers,
    velo,
    updateOrganization,
    addBranch,
    addStaff,
    addCourier,
    connectVelo,
    disconnectVelo,
    toggleVeloStream,
    triggerVeloSync,
    notify,
  } = useOMS();

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [veloEmail, setVeloEmail] = useState(velo.email || "");
  const [veloPassword, setVeloPassword] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState("");
  const [syncing, setSyncing] = useState(false);

  // Company profile form (kept in sync when live Velo.ai bootstrap resolves)
  const [compName, setCompName] = useState(organization.name);
  const [compBr, setCompBr] = useState(organization.brNumber);
  const [compPhone, setCompPhone] = useState(organization.phone);
  const [compAddress, setCompAddress] = useState(organization.address);
  const [compFooter, setCompFooter] = useState(organization.receiptFooter);
  const [logoUploading, setLogoUploading] = useState(false);

  useEffect(() => {
    setCompName(organization.name);
    setCompBr(organization.brNumber);
    setCompPhone(organization.phone);
    setCompAddress(organization.address);
    setCompFooter(organization.receiptFooter);
  }, [organization.name, organization.brNumber, organization.phone, organization.address, organization.receiptFooter]);

  useEffect(() => {
    if (velo.email) setVeloEmail(velo.email);
  }, [velo.email]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("Please select a PNG, JPG, SVG, or WebP logo image.");
      return;
    }
    setLogoUploading(true);
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (!src) {
        setLogoUploading(false);
        return;
      }
      // Normalize via offscreen canvas to crisp PNG so @react-pdf/renderer renders all formats reliably
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const pngDataUrl = canvas.toDataURL("image/png");
          updateOrganization({ logoUrl: pngDataUrl });
        } else {
          updateOrganization({ logoUrl: src });
        }
        setLogoUploading(false);
      };
      img.onerror = () => {
        updateOrganization({ logoUrl: src });
        setLogoUploading(false);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Add Branch / Staff / Courier states
  const [branchOpen, setBranchOpen] = useState(false);
  const [bName, setBName] = useState("");
  const [bCode, setBCode] = useState("");
  const [bCity, setBCity] = useState("");

  const [staffOpen, setStaffOpen] = useState(false);
  const [sName, setSName] = useState("");
  const [sEmail, setSEmail] = useState("");
  const [sPhone, setSPhone] = useState("");
  const [sRole, setSRole] = useState<StaffMember["role"]>("Sales Handler");

  const [courierOpen, setCourierOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cColombo, setCColombo] = useState(300);
  const [cOutstation, setCOutstation] = useState(420);

  const handleConnectVelo = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    setConnectError("");
    try {
      const res = await fetch("/api/integrations/velo/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: veloEmail,
          password: veloPassword,
          organizationId: organization.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Connection failed");
      connectVelo({
        email: data.email,
        veloUserId: data.veloUserId,
        workspaceId: data.workspaceId,
        workspaceName: data.workspaceName,
      });
      setConnectModalOpen(false);
      setVeloPassword("");
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : "Unable to authenticate with Velo.ai");
    } finally {
      setConnecting(false);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    await triggerVeloSync("Full Sync");
    setSyncing(false);
  };

  const TABS: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
    { id: "velo", label: "Integrations → Velo.ai Connect", icon: Sparkles },
    { id: "company", label: "Company Profile", icon: Building2 },
    { id: "branches", label: "Branches & Warehouses", icon: MapPin },
    { id: "staff", label: "Staff & Permissions", icon: Users },
    { id: "couriers", label: "Courier Rate Cards", icon: Truck },
  ];

  return (
    <div className="space-y-5">
      {/* Settings Navigation Pills */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer",
                tab === t.id
                  ? "bg-[#0F172A] text-white"
                  : "bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]"
              )}
            >
              <Icon className={cn("w-3.5 h-3.5", tab === t.id && t.id === "velo" && "text-[#60A5FA]")} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: VELO.AI CONNECT & BI-DIRECTIONAL SYNC */}
      {tab === "velo" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 space-y-5">
            {/* Connection Card */}
            <div className="velo-card p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#0F172A] flex items-center justify-center shrink-0">
                    <Sparkles className="w-6 h-6 text-[#60A5FA]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-[#0F172A]">Velo.ai WhatsApp AI Connect</h2>
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-[11px] font-semibold",
                          velo.connected ? "bg-[#ECFDF5] text-[#047857]" : "bg-[#FEF2F2] text-[#B91C1C]"
                        )}
                      >
                        {velo.connected ? "Connected • Live Realtime" : "Disconnected"}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-1">
                      Two-way sync for Products, Available Stock, +94 Customers, Inbound WhatsApp Orders, and Outbound Status Alerts.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {velo.connected ? (
                    <>
                      <Button variant="primary" size="sm" onClick={() => void handleManualSync()} disabled={syncing}>
                        <RefreshCw className={cn("w-3.5 h-3.5", syncing && "animate-spin")} />
                        {syncing ? "Syncing..." : "Sync Now"}
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => setConnectModalOpen(true)}>
                        Reconnect
                      </Button>
                      <Button variant="danger" size="sm" onClick={disconnectVelo}>
                        <Unlink className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  ) : (
                    <Button variant="brand" size="sm" onClick={() => setConnectModalOpen(true)}>
                      <Link2 className="w-3.5 h-3.5" /> Connect Velo.ai
                    </Button>
                  )}
                </div>
              </div>

              {velo.connected && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                  <div>
                    <div className="text-[#64748B]">Velo.ai Account</div>
                    <div className="font-semibold text-[#0F172A] mt-0.5">{velo.email}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Workspace ID</div>
                    <div className="font-mono font-semibold text-[#0F172A] mt-0.5">{velo.workspaceId}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Last Full Sync</div>
                    <div className="font-semibold text-[#0F172A] mt-0.5">{formatSLDateTime(velo.lastSyncedAt)}</div>
                  </div>
                </div>
              )}

              {/* Bi-Directional Sync Stream Toggles */}
              <div className="space-y-2.5 pt-2">
                <div className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">Sync Streams</div>
                {(
                  [
                    {
                      key: "productsAndStock",
                      title: "Products & Inventory (Two-Way)",
                      desc: "Syncs Name, SKU, Variants, Rs Price, Photos & Available Stock. Marks 0-stock items Out of Stock in Velo.ai bot immediately.",
                    },
                    {
                      key: "customers",
                      title: "Customers CRM (+94 Phone Deduplication)",
                      desc: "Merges WhatsApp contacts with OMS CRM including Delivery Address, City, District, and Order Count.",
                    },
                    {
                      key: "inboundOrders",
                      title: "Inbound WhatsApp Orders (Velo.ai → OMS)",
                      desc: "Auto-creates New orders tagged with Velo AI badge and reserves Committed stock in real time.",
                    },
                    {
                      key: "outboundStatusWhatsApp",
                      title: "Outbound WhatsApp Status Templates (OMS → Velo.ai)",
                      desc: "Sends automated customer updates for In Progress, Shipped (with Tracking #), Delivered, Canceled, and Return Marked.",
                    },
                  ] as const
                ).map((stream) => {
                  const enabled = velo.streams[stream.key];
                  return (
                    <div
                      key={stream.key}
                      className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#0F172A]">{stream.title}</div>
                        <div className="text-xs text-[#64748B] mt-0.5">{stream.desc}</div>
                      </div>
                      <button
                        onClick={() => toggleVeloStream(stream.key)}
                        className={cn(
                          "w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer",
                          enabled ? "bg-[#2563EB]" : "bg-[#CBD5E1]"
                        )}
                      >
                        <div
                          className={cn(
                            "h-5 w-5 rounded-full bg-white shadow transition-transform",
                            enabled ? "translate-x-5" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Live Sync Logs & Webhook Endpoint */}
          <div className="xl:col-span-5 space-y-5">
            <div className="velo-card-dark p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Inbound Webhook Endpoint</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#1E293B] text-[#60A5FA]">HMAC-SHA256</span>
              </div>
              <div className="font-mono text-xs bg-[#131C31] border border-[#24324D] rounded-xl p-3 text-[#E2E8F0] break-all">
                POST https://oms.veloai.pro/api/webhooks/velo
              </div>
              <p className="text-[11px] text-[#94A3B8]">
                Configure this endpoint in your Velo.ai Workspace Webhooks so confirmed WhatsApp orders reserve stock immediately.
              </p>
            </div>

            <div className="velo-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A]">Real-Time Sync Logs</h3>
                <span className="text-xs text-[#64748B]">{velo.logs.length} events</span>
              </div>
              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {velo.logs.map((log) => (
                  <div key={log.id} className="p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                        {log.stream}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-[#64748B]">
                        {log.direction}
                      </span>
                    </div>
                    <p className="text-[#475569]">{log.message}</p>
                    <div className="text-[10px] text-[#94A3B8]">{formatSLDateTime(log.timestamp)} • {log.recordsProcessed} records</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COMPANY PROFILE */}
      {tab === "company" && (
        <div className="velo-card p-6 max-w-2xl space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Company Profile &amp; Invoice Branding</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Your logo and business details appear on Invoices, Sales Orders, Receipts, 4×6 Waybill Slips, and the sidebar.
            </p>
          </div>

          {/* Store Logo Upload / Change Block */}
          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-2xl bg-white border border-[#CBD5E1] flex items-center justify-center overflow-hidden p-1.5 shrink-0 shadow-2xs">
                {organization.logoUrl ? (
                  <img
                    src={organization.logoUrl}
                    alt={organization.name}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <ImageIcon className="w-6 h-6 text-[#94A3B8]" />
                )}
              </div>
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">Store &amp; Invoice Logo</div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  {organization.logoUrl
                    ? "Active on all invoices, receipts, and courier slips."
                    : "Recommended: square or horizontal PNG/JPG with transparent or white background."}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer">
                {logoUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{organization.logoUrl ? "Change Logo" : "Add Logo"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>

              {organization.logoUrl && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => updateOrganization({ logoUrl: undefined })}
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Store / Company Name
              <Input value={compName} onChange={(e) => setCompName(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Business Registration (BR #)
              <Input value={compBr} onChange={(e) => setCompBr(e.target.value)} className="mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Hotline Phone (+94)
              <Input value={compPhone} onChange={(e) => setCompPhone(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Head Office Address
              <Input value={compAddress} onChange={(e) => setCompAddress(e.target.value)} className="mt-1" />
            </label>
          </div>
          <label className="block text-xs font-medium text-[#475569]">
            Invoice &amp; Thermal Slip Footer Message
            <textarea
              value={compFooter}
              onChange={(e) => setCompFooter(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-sm"
            />
          </label>
          <Button
            variant="primary"
            onClick={() =>
              updateOrganization({
                name: compName,
                brNumber: compBr,
                phone: compPhone,
                address: compAddress,
                receiptFooter: compFooter,
              })
            }
          >
            Save Company Profile
          </Button>
        </div>
      )}

      {/* TAB 3: BRANCHES */}
      {tab === "branches" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={() => setBranchOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> Add Branch / Warehouse
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {branches.map((b) => (
              <div key={b.id} className="velo-card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8]">{b.code}</span>
                  {b.isDefault && <span className="text-[11px] font-semibold text-[#047857]">Default Hub</span>}
                </div>
                <h3 className="text-base font-semibold text-[#0F172A]">{b.name}</h3>
                <p className="text-xs text-[#64748B]">{b.address}, {b.city}</p>
                <div className="text-xs font-mono text-[#475569]">{b.phone}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: STAFF ROLES & PERMISSIONS */}
      {tab === "staff" && (
        <div className="velo-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">Staff Roles &amp; Access Control</h3>
              <p className="text-xs text-[#64748B]">Roles: Admin, Manager, Sales Handler, Packer</p>
            </div>
            <Button variant="primary" size="sm" onClick={() => setStaffOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> Invite Staff
            </Button>
          </div>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase">
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Contact</th>
                <th className="py-2.5 px-3">Branch</th>
                <th className="py-2.5 px-3">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {staff.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 px-3 font-semibold">{m.name}</td>
                  <td className="py-3 px-3 text-xs text-[#64748B]">{m.email} • {m.phone}</td>
                  <td className="py-3 px-3 text-xs">{m.branchName}</td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0]">
                      <ShieldCheck className="w-3 h-3 text-[#2563EB]" /> {m.role}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: COURIER PARTNERS & RATE CARDS */}
      {tab === "couriers" && (
        <div className="velo-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">Sri Lankan Courier Partners &amp; Delivery Rate Cards</h3>
              <p className="text-xs text-[#64748B]">Colombo vs Suburbs vs Outstation rates and COD fee %</p>
            </div>
            <Button variant="primary" size="sm" onClick={() => setCourierOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> Add Courier
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[680px]">
              <thead>
                <tr className="border-b border-[#EEF2F7] text-[11px] font-semibold text-[#94A3B8] uppercase">
                  <th className="py-2.5 px-3">Courier Partner</th>
                  <th className="py-2.5 px-3 text-right">Colombo</th>
                  <th className="py-2.5 px-3 text-right">Suburbs</th>
                  <th className="py-2.5 px-3 text-right">Outstation</th>
                  <th className="py-2.5 px-3 text-right">COD Fee %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {couriers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-3 font-semibold text-[#0F172A]">{c.name}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatLKR(c.colomboRate)}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatLKR(c.suburbsRate)}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatLKR(c.outstationRate)}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-medium">{c.codFeePercent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Connect Velo.ai Account Linking Modal */}
      <Modal
        open={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        title="Connect Velo.ai Account"
        subtitle="Authenticates via /api/integrations/velo/connect, encrypts tokens in velo_integrations, and runs Initial Full Sync"
      >
        <form onSubmit={handleConnectVelo} className="space-y-4">
          <label className="block text-xs font-medium text-[#475569]">
            Velo.ai Account Email *
            <Input
              type="email"
              required
              value={veloEmail}
              onChange={(e) => setVeloEmail(e.target.value)}
              className="mt-1"
              placeholder="you@store.lk"
            />
          </label>
          <label className="block text-xs font-medium text-[#475569]">
            Velo.ai Password *
            <Input
              type="password"
              required
              minLength={4}
              value={veloPassword}
              onChange={(e) => setVeloPassword(e.target.value)}
              className="mt-1"
              placeholder="••••••••"
            />
          </label>
          {connectError && <div className="text-xs text-[#DC2626] bg-[#FEF2F2] p-3 rounded-xl">{connectError}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setConnectModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={connecting}>
              {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              {connecting ? "Authenticating & Syncing..." : "Link & Run Initial Sync"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Branch Modal */}
      <Modal open={branchOpen} onClose={() => setBranchOpen(false)} title="Add Branch / Warehouse">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addBranch({ name: bName, code: bCode.toUpperCase(), city: bCity, address: bCity, phone: organization.phone, isDefault: false });
            setBranchOpen(false);
            setBName("");
            setBCode("");
          }}
          className="space-y-3"
        >
          <Input required value={bName} onChange={(e) => setBName(e.target.value)} placeholder="Branch Name (e.g. Jaffna Hub BR4)" />
          <div className="grid grid-cols-2 gap-3">
            <Input required value={bCode} onChange={(e) => setBCode(e.target.value)} placeholder="Code (e.g. BR4)" />
            <Input required value={bCity} onChange={(e) => setBCity(e.target.value)} placeholder="City" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setBranchOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Branch</Button>
          </div>
        </form>
      </Modal>

      {/* Add Staff Modal */}
      <Modal open={staffOpen} onClose={() => setStaffOpen(false)} title="Invite Staff Member">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addStaff({ name: sName, email: sEmail, phone: sPhone, role: sRole, branchName: branches[0]?.name || "Main BR1", active: true });
            setStaffOpen(false);
            setSName("");
            setSEmail("");
          }}
          className="space-y-3"
        >
          <Input required value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Full Name" />
          <div className="grid grid-cols-2 gap-3">
            <Input required type="email" value={sEmail} onChange={(e) => setSEmail(e.target.value)} placeholder="Email" />
            <Input required value={sPhone} onChange={(e) => setSPhone(e.target.value)} placeholder="0771234567" />
          </div>
          <Select value={sRole} onChange={(e) => setSRole(e.target.value as StaffMember["role"])}>
            <option value="Admin">Admin</option>
            <option value="Manager">Manager</option>
            <option value="Sales Handler">Sales Handler</option>
            <option value="Packer">Packer</option>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setStaffOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Add Staff</Button>
          </div>
        </form>
      </Modal>

      {/* Add Courier Modal */}
      <Modal open={courierOpen} onClose={() => setCourierOpen(false)} title="Add Courier Partner">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addCourier({
              name: cName,
              colomboRate: Number(cColombo),
              suburbsRate: Number(cColombo) + 50,
              outstationRate: Number(cOutstation),
              codFeePercent: 1.5,
              trackingUrlTemplate: "https://track.lk/{tracking}",
              active: true,
            });
            setCourierOpen(false);
            setCName("");
          }}
          className="space-y-3"
        >
          <Input required value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Courier Name (e.g. Citypak / Pronto)" />
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-[#475569]">
              Colombo Rate (LKR)
              <Input type="number" value={cColombo} onChange={(e) => setCColombo(Number(e.target.value))} className="mt-1" />
            </label>
            <label className="text-xs text-[#475569]">
              Outstation Rate (LKR)
              <Input type="number" value={cOutstation} onChange={(e) => setCOutstation(Number(e.target.value))} className="mt-1" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCourierOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Courier</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="velo-card p-8 text-sm text-[#64748B]">Loading settings...</div>}>
      <SettingsContent />
    </Suspense>
  );
}
