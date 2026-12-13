"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Award,
  Bell,
  CalendarDays,
  CalendarRange,
  Camera,
  Compass,
  Crown,
  History,
  LayoutDashboard,
  Menu,
  Settings,
  ShieldCheck,
  Sliders,
  Trophy,
  User,
  X,
} from "lucide-react";
import { useApp } from "./AppProvider";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/track", label: "AI Camera Coach", icon: Camera, primary: true },
  { href: "/plans", label: "Training Plans", icon: CalendarRange },
  { href: "/calibration", label: "Calibration", icon: Sliders },
  { href: "/categories", label: "Push-Up Library", icon: Compass },
  { href: "/activity", label: "Activity Graph", icon: CalendarDays },
  { href: "/history", label: "History", icon: History },
  { href: "/ranks", label: "Power Tiers", icon: Crown },
  { href: "/achievements", label: "Achievements", icon: Award },
  { href: "/leaderboards", label: "Leaderboards", icon: Trophy },
  { href: "/reminders", label: "Smart Alarms", icon: Bell },
  { href: "/profile", label: "Profile & Stats", icon: User },
  { href: "/settings", label: "Settings & Privacy", icon: Settings },
];

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, tierProgress, totalVerifiedReps } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Distraction-free live tracking mode hides sidebar clutter on /track
  const isTrackRoute = pathname === "/track";

  if (isTrackRoute) {
    return (
      <div className="min-h-screen bg-[#05070B] text-slate-100">{children}</div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#05070B] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#080B11] lg:flex">
        <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20">
            <Activity className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">
              ApexForm AI
            </p>
            <p className="text-[11px] font-medium text-emerald-400">
              On-Device Pose Coach
            </p>
          </div>
        </div>

        <div className="p-4">
          <Link
            href="/track"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            <Camera className="h-4 w-4" />
            Start AI Tracking
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Primary navigation">
          {NAV_ITEMS.filter((i) => !i.primary).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-slate-800/90 text-white"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? "text-emerald-400" : "text-slate-500"}`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-xl border border-slate-800 bg-[#0D1219] p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                {profile.displayName}
              </span>
              <span
                className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: `${tierProgress.currentTier.colorHex}20`,
                  color: tierProgress.currentTier.colorHex,
                }}
              >
                {tierProgress.currentTier.name}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400 tabular-nums">
              {totalVerifiedReps.toLocaleString()} verified reps
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-400/90">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Local-only video processing</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#080B11]/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950">
              <Activity className="h-4 w-4 stroke-[2.5]" />
            </div>
            <span className="text-sm font-bold text-white">ApexForm AI</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/track"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              <Camera className="h-3.5 w-3.5" />
              Track
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-200"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {mobileMenuOpen ? (
          <div className="border-b border-slate-800 bg-[#080B11] p-3 lg:hidden">
            <nav className="grid grid-cols-2 gap-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                      active
                        ? "bg-slate-800 text-white"
                        : "text-slate-400 hover:bg-slate-900"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#05070B] text-slate-100">{children}</div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
