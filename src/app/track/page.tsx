import React, { Suspense } from "react";
import { LiveCoachView } from "@/components/LiveCoachView";

export default function TrackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#05070B] text-sm text-slate-400">
          Initializing Live AI Push-Up Coach...
        </div>
      }
    >
      <LiveCoachView />
    </Suspense>
  );
}
