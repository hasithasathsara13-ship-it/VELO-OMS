"use client";

import React, { useState } from "react";
import { Plus, Landmark, Wallet } from "lucide-react";
import { useOMS } from "@/lib/store";
import { formatLKR, formatSLDate } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";

export default function BankAccountsPage() {
  const { organization, bankAccounts, expenses, otherIncome, addBankAccount } = useOMS();
  const [open, setOpen] = useState(false);

  const [bankName, setBankName] = useState("Bank of Ceylon (BOC)");
  const [accountName, setAccountName] = useState(organization.name || "");
  const [accountNumber, setAccountNumber] = useState("");
  const [branch, setBranch] = useState("Colombo");
  const [balance, setBalance] = useState(0);
  const [type, setType] = useState<"Bank" | "Cash Drawer">("Bank");

  const totalCash = bankAccounts.reduce((s, b) => s + b.balance, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    addBankAccount({ bankName, accountName, accountNumber, branch, balance: Number(balance), type });
    setOpen(false);
    setAccountNumber("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="velo-card px-5 py-3 flex items-center gap-4">
          <span className="text-xs text-[#64748B] uppercase font-semibold">Total Cash & Bank Balance</span>
          <span className="text-xl font-bold text-[#0F172A] tabular-nums">{formatLKR(totalCash)}</span>
        </div>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="w-3.5 h-3.5" /> Add Bank / Cash Account
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {bankAccounts.length === 0 && (
          <div className="md:col-span-2 lg:col-span-4 velo-card p-10 text-center text-sm text-[#64748B]">
            No bank accounts or cash drawers added yet. Click &ldquo;Add Bank / Cash Account&rdquo; to track COD settlements and expenses.
          </div>
        )}
        {bankAccounts.map((acc) => (
          <div key={acc.id} className="velo-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-9 w-9 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
                {acc.type === "Bank" ? <Landmark className="w-4 h-4" /> : <Wallet className="w-4 h-4" />}
              </div>
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0]">
                {acc.type}
              </span>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">{acc.bankName}</h3>
              <p className="text-xs text-[#64748B]">{acc.accountName}</p>
              <p className="text-[11px] font-mono text-[#94A3B8] mt-0.5">{acc.accountNumber} • {acc.branch}</p>
            </div>
            <div className="pt-2 border-t border-[#EEF2F7]">
              <div className="text-[10px] text-[#64748B] uppercase">Current Balance</div>
              <div className="text-lg font-bold text-[#0F172A] tabular-nums">{formatLKR(acc.balance)}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Recent Account Ledger */}
      <div className="velo-card p-5 space-y-3">
        <h3 className="text-base font-semibold text-[#0F172A]">Recent Settlements &amp; Expense Transactions</h3>
        <div className="divide-y divide-[#F1F5F9] text-sm">
          {otherIncome.length === 0 && expenses.length === 0 && (
            <div className="py-8 text-center text-sm text-[#64748B]">
              No income or expense entries recorded yet. Log operating expenses or other income from Profit &amp; Loss.
            </div>
          )}
          {otherIncome.map((inc) => (
            <div key={inc.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-[#0F172A]">{inc.description}</div>
                <div className="text-xs text-[#64748B]">{inc.category} • {inc.bankAccountName} • {formatSLDate(inc.date)}</div>
              </div>
              <div className="font-semibold text-[#047857] tabular-nums">+{formatLKR(inc.amount)}</div>
            </div>
          ))}
          {expenses.map((exp) => (
            <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-[#0F172A]">{exp.description}</div>
                <div className="text-xs text-[#64748B]">{exp.category} • {exp.bankAccountName} • {formatSLDate(exp.date)}</div>
              </div>
              <div className="font-semibold text-[#DC2626] tabular-nums">-{formatLKR(exp.amount)}</div>
            </div>
          ))}
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Sri Lankan Bank Account or Cash Drawer">
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Account Type
              <Select value={type} onChange={(e) => setType(e.target.value as "Bank" | "Cash Drawer")} className="mt-1">
                <option value="Bank">Sri Lankan Bank</option>
                <option value="Cash Drawer">Cash Drawer</option>
              </Select>
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Bank / Drawer Name *
              <Input required value={bankName} onChange={(e) => setBankName(e.target.value)} className="mt-1" placeholder="Commercial Bank / Sampath / HNB / BOC / NDB" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Account Holder Name *
              <Input required value={accountName} onChange={(e) => setAccountName(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Account Number *
              <Input required value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} className="mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Branch
              <Input value={branch} onChange={(e) => setBranch(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Opening Balance (LKR)
              <Input type="number" value={balance} onChange={(e) => setBalance(Number(e.target.value))} className="mt-1" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Add Account</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
