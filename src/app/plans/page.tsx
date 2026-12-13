import React, { Suspense } from "react";
import { TrainingPlansView } from "@/components/TrainingPlansView";

export default function PlansPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-800 bg-[#0D1219] p-8 text-center text-sm text-slate-400">
          Loading training plans...
        </div>
      }
    >
      <TrainingPlansView />
    </Suspense>
  );
}
