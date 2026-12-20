import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format Sri Lankan Rupees: Rs 1,225.00
 */
export function formatLKR(amount: number, showSign = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (safe < 0) return `-Rs ${formatted}`;
  if (showSign && safe > 0) return `+Rs ${formatted}`;
  return `Rs ${formatted}`;
}

/**
 * Auto-normalize Sri Lankan phone numbers to +947XXXXXXXX
 * Accepts: 0771234567, 771234567, 94771234567, +94 77 123 4567, 077-123-4567
 */
export function normalizeSLPhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (!cleaned) return "";
  if (cleaned.startsWith("+94")) {
    return `+94${cleaned.slice(3).replace(/^0/, "")}`;
  }
  if (cleaned.startsWith("94") && cleaned.length >= 11) {
    return `+${cleaned}`;
  }
  if (cleaned.startsWith("0") && cleaned.length === 10) {
    return `+94${cleaned.slice(1)}`;
  }
  if (/^7\d{8}$/.test(cleaned)) {
    return `+94${cleaned}`;
  }
  return cleaned.startsWith("+") ? cleaned : `+94${cleaned}`;
}

/**
 * Format ISO date to Sri Lankan DD/MM/YYYY in Asia/Colombo timezone
 */
export function formatSLDate(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return formatter.format(date);
}

/**
 * Format date & time in Sri Lanka Standard Time (SLST)
 */
export function formatSLDateTime(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/**
 * Return current date string YYYY-MM-DD in Asia/Colombo
 */
export function todaySLISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Convert any ISO timestamp or YYYY-MM-DD string to YYYY-MM-DD in Asia/Colombo (SLST)
 */
export function toSLDateISO(dateInput: string | Date): string {
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    return dateInput.trim();
  }
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return todaySLISO();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Calculate age in days between an ISO date and now (Asia/Colombo)
 */
export function ageInDays(dateInput: string): number {
  const start = new Date(dateInput).getTime();
  if (Number.isNaN(start)) return 0;
  const now = Date.now();
  return Math.max(0, Math.floor((now - start) / (1000 * 60 * 60 * 24)));
}
