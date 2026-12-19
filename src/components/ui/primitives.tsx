"use client";

import React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/format";
import type { OrderStatus, PaymentStatus } from "@/types/oms";

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "brand" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary:
      "bg-[#2563EB] text-white hover:bg-[#1D4ED8] border border-[#2563EB] shadow-[0_2px_10px_-2px_rgba(37,99,235,0.4)]",
    brand:
      "bg-[#0F172A] text-white hover:bg-[#1E293B] border border-[#0F172A] shadow-xs",
    secondary:
      "bg-white text-[#0F172A] hover:bg-[#F8FAFC] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)]",
    ghost:
      "bg-transparent text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] border border-transparent",
    danger:
      "bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] border border-[#FECACA]",
  };
  const sizes = {
    sm: "px-3.5 py-1.5 text-xs rounded-full gap-1.5",
    md: "px-4 py-2 text-sm rounded-full gap-2",
    lg: "px-5 py-2.5 text-sm rounded-full gap-2",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-medium transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function StatusPill({ status }: { status: OrderStatus }) {
  const styles: Record<OrderStatus, string> = {
    Pending: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    Verified: "bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]",
    Packed: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    "At Dest. Warehouse": "bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]",
    "Assigned to Driver": "bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]",
    Delivered: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
    "Re-Route": "bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]",
    Rescheduled: "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]",
    Return: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    Cancelled: "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]",
  };
  const dotColors: Record<OrderStatus, string> = {
    Pending: "bg-[#2563EB]",
    Verified: "bg-[#06B6D4]",
    Packed: "bg-[#F59E0B]",
    "At Dest. Warehouse": "bg-[#4F46E5]",
    "Assigned to Driver": "bg-[#0284C7]",
    Delivered: "bg-[#10B981]",
    "Re-Route": "bg-[#EA580C]",
    Rescheduled: "bg-[#7C3AED]",
    Return: "bg-[#EF4444]",
    Cancelled: "bg-[#64748B]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap",
        styles[status] || "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]"
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dotColors[status] || "bg-[#64748B]")} />
      {status}
    </span>
  );
}

export function PaymentPill({ status }: { status: PaymentStatus }) {
  const map: Record<PaymentStatus, string> = {
    Paid: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
    Pending: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    Partial: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    Refunded: "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]",
  };
  return (
    <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border", map[status])}>
      {status}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 backdrop-blur-[3px] p-4">
      <div
        className={cn(
          "w-full bg-white rounded-[22px] border border-[#E2E8F0] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-[#EEF2F7]">
          <div>
            <h3 className="text-lg font-semibold text-[#0F172A]">{title}</h3>
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#2563EB] transition-all",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#2563EB] transition-all",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}
