"use client";

import React, { useState } from "react";
import { Plus, Download, CalendarDays, Clock } from "lucide-react";
import { useOMS } from "@/lib/store";
import { cn, formatSLDate, todaySLISO } from "@/lib/format";
import { Button, Input, Modal, Select } from "@/components/ui/primitives";
import type { CalendarEvent } from "@/types/oms";

const TYPE_STYLES: Record<CalendarEvent["type"], string> = {
  "Delivery Follow-up": "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  "Supplier Restock": "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
  "Expense Due": "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
  General: "bg-[#E9F1FA] text-[#225EA8] border-[#C8DDF5]",
};

export default function CalendarPage() {
  const { calendarEvents, addCalendarEvent, notify } = useOMS();
  const [view, setView] = useState<"Month" | "Week" | "Agenda">("Month");
  const [addOpen, setAddOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todaySLISO());
  const [time, setTime] = useState("10:00 AM");
  const [type, setType] = useState<CalendarEvent["type"]>("Delivery Follow-up");
  const [description, setDescription] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    addCalendarEvent({ title, date, time, type, description });
    setAddOpen(false);
    setTitle("");
    setDescription("");
  };

  const handleDownloadICS = () => {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Velo OMS//Sri Lanka Ops Calendar//EN",
      ...calendarEvents.flatMap((ev) => [
        "BEGIN:VEVENT",
        `SUMMARY:${ev.title}`,
        `DTSTART:${ev.date.replace(/-/g, "")}`,
        `DESCRIPTION:${ev.description}`,
        "END:VEVENT",
      ]),
      "END:VCALENDAR",
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Velo-OMS-Calendar-${todaySLISO()}.ics`;
    a.click();
    notify("Downloaded Velo OMS Calendar (.ics)");
  };

  const todayIso = todaySLISO();
  const [calYear, calMonth] = todayIso.split("-").map(Number);
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const monthLabel = new Date(calYear, calMonth - 1, 1).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-white border border-[#E2E8F0] p-1 rounded-full">
          {(["Month", "Week", "Agenda"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setView(m)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors",
                view === m ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              )}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleDownloadICS}>
            <Download className="w-3.5 h-3.5" /> Download .ics
          </Button>
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Add event
          </Button>
        </div>
      </div>

      {view === "Month" ? (
        <div className="velo-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#2563EB]" /> {monthLabel}
            </h2>
            <span className="text-xs text-[#64748B]">Sri Lanka Standard Time (SLST)</span>
          </div>
          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold text-[#64748B] uppercase mb-2">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {days.map((day) => {
              const iso = `${calYear}-${String(calMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const evs = calendarEvents.filter((e) => e.date === iso);
              return (
                <div
                  key={day}
                  className={cn(
                    "min-h-[96px] p-2 rounded-2xl border transition-colors",
                    iso === todayIso
                      ? "bg-[#EFF6FF]/60 border-[#2563EB]"
                      : "bg-[#F8FAFC] border-[#E2E8F0]"
                  )}
                >
                  <div className="text-xs font-semibold text-[#0F172A] mb-1">{day}</div>
                  <div className="space-y-1">
                    {evs.map((ev) => (
                      <div
                        key={ev.id}
                        className={cn("text-[10px] font-medium px-1.5 py-1 rounded-lg border truncate", TYPE_STYLES[ev.type])}
                        title={`${ev.time} — ${ev.title}`}
                      >
                        {ev.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="velo-card p-5 space-y-3">
          <h3 className="text-base font-semibold text-[#0F172A]">{view} Schedule</h3>
          <div className="divide-y divide-[#F1F5F9]">
            {calendarEvents.length === 0 && (
              <div className="py-10 text-center text-sm text-[#64748B]">
                No operations events scheduled yet. Click &ldquo;Add event&rdquo; to schedule delivery follow-ups, restock arrivals, or expense reminders.
              </div>
            )}
            {calendarEvents.map((ev) => (
              <div key={ev.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-medium border", TYPE_STYLES[ev.type])}>
                      {ev.type}
                    </span>
                    <span className="text-sm font-semibold text-[#0F172A]">{ev.title}</span>
                  </div>
                  <p className="text-xs text-[#64748B]">{ev.description}</p>
                </div>
                <div className="text-right text-xs text-[#475569] flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span className="font-semibold tabular-nums">{formatSLDate(ev.date)}</span>
                  <span>• {ev.time}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Schedule Operations Event">
        <form onSubmit={handleAdd} className="space-y-4">
          <label className="block text-xs font-medium text-[#475569]">
            Event Title *
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1" placeholder="e.g. Call Koombiyo Hub regarding delayed parcels" />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="text-xs font-medium text-[#475569]">
              Date *
              <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Time
              <Input value={time} onChange={(e) => setTime(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-[#475569]">
              Category
              <Select value={type} onChange={(e) => setType(e.target.value as CalendarEvent["type"])} className="mt-1">
                <option value="Delivery Follow-up">Delivery Follow-up</option>
                <option value="Supplier Restock">Supplier Restock</option>
                <option value="Expense Due">Expense Due</option>
                <option value="General">General</option>
              </Select>
            </label>
          </div>
          <label className="block text-xs font-medium text-[#475569]">
            Details
            <Input value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Event</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
