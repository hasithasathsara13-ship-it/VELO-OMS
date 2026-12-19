import React from "react";

export default function DashboardLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-label="Loading workspace view">
      {/* Top KPI Row Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="velo-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 rounded-full bg-[#E2E8F0]" />
              <div className="h-5 w-20 rounded-full bg-[#EFF6FF]" />
            </div>
            <div className="h-8 w-36 rounded-lg bg-[#E2E8F0]" />
            <div className="h-2.5 w-28 rounded-full bg-[#F1F5F9]" />
          </div>
        ))}
      </div>

      {/* Toolbar / Filters Skeleton */}
      <div className="velo-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="h-9 w-56 rounded-full bg-[#F1F5F9]" />
          <div className="h-9 w-28 rounded-full bg-[#F1F5F9]" />
          <div className="h-9 w-28 rounded-full bg-[#F1F5F9]" />
        </div>
        <div className="h-9 w-32 rounded-full bg-[#EFF6FF]" />
      </div>

      {/* Data Table / Cards Skeleton */}
      <div className="velo-card p-5 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-[#EEF2F7]">
          <div className="h-4 w-40 rounded-full bg-[#E2E8F0]" />
          <div className="h-4 w-24 rounded-full bg-[#F1F5F9]" />
        </div>
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center justify-between py-2.5 gap-4">
            <div className="flex items-center gap-3 flex-1">
              <div className="h-8 w-8 rounded-xl bg-[#F1F5F9] shrink-0" />
              <div className="space-y-1.5 flex-1 max-w-xs">
                <div className="h-3.5 w-3/4 rounded-full bg-[#E2E8F0]" />
                <div className="h-2.5 w-1/2 rounded-full bg-[#F1F5F9]" />
              </div>
            </div>
            <div className="h-6 w-20 rounded-full bg-[#F1F5F9]" />
            <div className="h-4 w-24 rounded-full bg-[#E2E8F0]" />
          </div>
        ))}
      </div>
    </div>
  );
}
