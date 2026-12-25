import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const getMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: (...args: unknown[]) => getMock(...args), put: vi.fn() },
}));
vi.mock("@/config/env", () => ({ env: { NEXT_PUBLIC_DEMO_MODE: false } }));

import { isValidHours } from "@/features/admin-dashboard/components/alert-settings-card";
import { DashboardKpis } from "@/features/admin-dashboard/components/dashboard-kpis";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { en } from "@/lib/i18n";

const period = {
  from: "2026-12-25T00:00:00Z",
  to: "2026-12-25T12:00:00Z",
  newUsers: 0,
  contactReveals: 0,
  uniqueContacts: 0,
  contactedWithin7d: { cohort: 0, contacted: 0, share: null },
  waitlist: 0,
  utm: [],
};

describe("admin dashboard", () => {
  it("shows the empty states instead of 0%", async () => {
    getMock.mockResolvedValue({
      generatedAt: "2026-12-25T12:00:00Z",
      timeZone: "Africa/Cairo",
      trackingSince: "2026-12-20T00:00:00Z",
      snapshot: {
        activeIndividual: 0,
        activeMerchant: 0,
        merchantShare: null,
        awaitingReview: 0,
        oldestReviewEnteredAt: null,
        overdueListings: 0,
        overdueReports: 0,
        overdueProofs: 0,
      },
      periods: { today: period, last7: period, last30: period },
    });

    render(
      <LanguageProvider lang="en">
        <QueryClientProvider client={new QueryClient()}>
          <DashboardKpis />
        </QueryClientProvider>
      </LanguageProvider>
    );

    expect(
      await screen.findByText(en["adminDashboard.noActiveListings"])
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Not enough data yet, tracking since 20 Dec 2026/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(en["adminDashboard.noSignups"])
    ).toBeInTheDocument();
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
  });

  it("says there is no data when tracking has not started", async () => {
    getMock.mockResolvedValue({
      generatedAt: "2026-12-25T12:00:00Z",
      timeZone: "Africa/Cairo",
      trackingSince: null,
      snapshot: {
        activeIndividual: 0,
        activeMerchant: 0,
        merchantShare: null,
        awaitingReview: 0,
        oldestReviewEnteredAt: null,
        overdueListings: 0,
        overdueReports: 0,
        overdueProofs: 0,
      },
      periods: { today: period, last7: period, last30: period },
    });

    render(
      <LanguageProvider lang="en">
        <QueryClientProvider client={new QueryClient()}>
          <DashboardKpis />
        </QueryClientProvider>
      </LanguageProvider>
    );

    expect(
      await screen.findByText(en["adminDashboard.notEnoughDataNoDate"])
    ).toBeInTheDocument();
    expect(screen.queryByText(/tracking since/)).not.toBeInTheDocument();
  });

  it("accepts alert hours from 1 to 168 only", () => {
    expect(["1", "168"].every(isValidHours)).toBe(true);
    expect(["0", "169", "1.5", "", "x"].some(isValidHours)).toBe(false);
  });
});
