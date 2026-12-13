import React, { Suspense } from "react";
import { SessionSummaryView } from "@/components/SessionSummaryView";

export default function SessionSummaryPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-8 text-center text-sm text-slate-400">
          Loading workout summary...
        </div>
      }
    >
      <SessionSummaryView />
    </Suspense>
  );
}
