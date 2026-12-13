import React, { Suspense } from "react";
import { PlanDetailView } from "@/components/PlanDetailView";

export default function PlanDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-8 text-center text-sm text-slate-400">
          Loading training plan schedule...
        </div>
      }
    >
      <PlanDetailView />
    </Suspense>
  );
}
