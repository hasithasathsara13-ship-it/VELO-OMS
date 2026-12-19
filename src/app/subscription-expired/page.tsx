"use client";

import React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CalendarX2,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useWorkspace } from "@/lib/workspace-context";
import { getSubscriptionDisplayStatus } from "@/lib/auth-org";
import { formatSLDate } from "@/lib/format";
import { Button } from "@/components/ui/primitives";

export default function SubscriptionExpiredPage() {
  const router = useRouter();
  const { user, organizations, loading, refreshWorkspace, signOut } = useWorkspace();
  const [checking, setChecking] = React.useState(false);

  const handleRecheck = async () => {
    setChecking(true);
    await refreshWorkspace();
    setChecking(false);
    router.replace("/dashboard");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-[#F5F7FB]">
      <div className="w-full max-w-xl space-y-5">
        <div className="flex flex-col items-center text-center">
          <div className="h-14 w-14 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center mb-3 shadow-xs">
            <ShieldAlert className="w-7 h-7 text-[#DC2626]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Subscription Access Expired
          </h1>
          <p className="text-sm text-[#64748B] mt-1.5 max-w-md">
            {user?.email ? (
              <>
                Your account <span className="font-medium text-[#0F172A]">{user.email}</span> does
                not currently have an active Velo AI subscription.
              </>
            ) : (
              "Your linked Velo AI organization(s) require an active subscription to access the merchant dashboard."
            )}
          </p>
        </div>

        <div className="velo-card p-6 space-y-5">
          {/* Linked organizations expiry table */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Linked Organizations
            </div>
            {loading ? (
              <div className="h-16 rounded-xl bg-[#F1F5F9] animate-pulse" />
            ) : organizations.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B] flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                <span>
                  No active businesses are linked to your account yet. Contact Velo AI support after
                  payment confirmation.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {organizations.map((org) => {
                  const status = getSubscriptionDisplayStatus(org);
                  return (
                    <div
                      key={org.shopId}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4 text-[#475569]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#0F172A] truncate">
                            {org.name}
                          </div>
                          <div className="text-xs text-[#64748B]">
                            Plan: <span className="font-medium text-[#334155]">{org.plan}</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
                          {status.label}
                        </span>
                        <div className="text-[11px] text-[#64748B] mt-1 flex items-center justify-end gap-1">
                          <CalendarX2 className="w-3 h-3" />
                          <span>
                            {org.subscriptionExpiresAt
                              ? `Expired ${formatSLDate(org.subscriptionExpiresAt)}`
                              : "Awaiting activation"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Renewal Instructions */}
          <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 space-y-2">
            <div className="text-xs font-semibold text-[#1E3A8A] flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-[#2563EB]" />
              <span>How to Renew & Reactivate Instantly</span>
            </div>
            <ol className="text-xs text-[#1E40AF] space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Complete your monthly or annual renewal via Bank Transfer or Card through your Velo
                AI billing invoice.
              </li>
              <li>
                Send your payment slip + business name to Velo AI Billing Support on WhatsApp or
                email <span className="font-semibold">billing@velo.ai</span>.
              </li>
              <li>
                Once our team extends your subscription in Velo Admin, click{" "}
                <span className="font-semibold">Check Access Again</span> below — all your orders,
                WhatsApp sync, and inventory remain intact.
              </li>
            </ol>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              variant="secondary"
              onClick={() => void signOut()}
              className="gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleRecheck()}
              disabled={checking}
              className="gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
              <span>{checking ? "Checking..." : "Check Access Again"}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
