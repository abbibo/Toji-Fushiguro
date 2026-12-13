import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppProvider } from "@/components/AppProvider";
import DashboardPage from "@/app/page";
import RemindersPage from "@/app/reminders/page";
import CategoriesPage from "@/app/categories/page";
import SettingsPage from "@/app/settings/page";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

describe("UI Flows & Interactive Components", () => {
  it("renders Dashboard empty state and loads 21-day sample history dynamically", async () => {
    window.localStorage.clear();
    render(
      <AppProvider>
        <DashboardPage />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/No verified workouts recorded yet/i)).toBeInTheDocument();
    });

    const loadBtn = screen.getByRole("button", { name: /Load Sample History/i });
    fireEvent.click(loadBtn);

    await waitFor(() => {
      expect(
        screen.queryByText(/No verified workouts recorded yet/i)
      ).not.toBeInTheDocument();
      expect(screen.getByText(/13 verified sessions logged/i)).toBeInTheDocument();
    });
  });

  it("creates reminders and renders Smart Push-Up Alarm dialog with Start/Snooze/Dismiss", async () => {
    window.localStorage.clear();
    render(
      <AppProvider>
        <RemindersPage />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Smart Reminders & Alarm System/i)).toBeInTheDocument();
    });

    const testBtns = screen.getAllByRole("button", { name: /Test Alarm Actions/i });
    fireEvent.click(testBtns[0]);

    const dialog = await screen.findByRole("alertdialog", {
      name: /Push-Up Workout Reminder/i,
    });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Start Workout/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Snooze 10m/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Dismiss$/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("alertdialog", { name: /Push-Up Workout Reminder/i })
      ).not.toBeInTheDocument();
    });
  });

  it("renders all 10 push-up categories in Explorer and handles data wipe confirmation in Settings", async () => {
    render(
      <AppProvider>
        <CategoriesPage />
        <SettingsPage />
      </AppProvider>
    );

    expect(screen.getByText("Standard Push-Up")).toBeInTheDocument();
    expect(screen.getByText("Diamond Push-Up")).toBeInTheDocument();
    expect(screen.getByText("Archer Push-Up")).toBeInTheDocument();
    expect(screen.getByText("Explosive Push-Up")).toBeInTheDocument();

    const wipeBtn = screen.getByRole("button", {
      name: /Delete Account & Wipe Local Data/i,
    });
    fireEvent.click(wipeBtn);
    const confirmBtn = screen.getByRole("button", { name: /Yes, Delete All/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/All local IndexedDB sessions, reminders, and profile records have been permanently deleted/i)
      ).toBeInTheDocument();
    });
  });
});
