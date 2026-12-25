import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import type {
  AdminDashboard,
  AlertSettings,
  DashboardPeriod,
} from "@/features/admin-dashboard/types";

const demoPeriod = (scale: number): DashboardPeriod => ({
  from: "2026-12-19T22:00:00Z",
  to: "2026-12-25T12:00:00Z",
  newUsers: 4 * scale,
  contactReveals: 9 * scale,
  uniqueContacts: 7 * scale,
  contactedWithin7d: { cohort: 0, contacted: 0, share: null },
  waitlist: scale,
  utm: [
    { source: "direct", count: 3 * scale },
    { source: "facebook", count: scale },
  ],
});

const DEMO_DASHBOARD: AdminDashboard = {
  generatedAt: "2026-12-25T12:00:00Z",
  timeZone: "Africa/Cairo",
  trackingSince: "2026-12-20T00:00:00Z",
  snapshot: {
    activeIndividual: 34,
    activeMerchant: 12,
    merchantShare: 12 / 46,
    awaitingReview: 2,
    oldestReviewEnteredAt: "2026-12-18T09:00:00Z",
    overdueListings: 2,
    overdueReports: 1,
    overdueProofs: 0,
  },
  periods: {
    today: demoPeriod(1),
    last7: demoPeriod(5),
    last30: demoPeriod(18),
  },
};

let demoAlerts: AlertSettings = {
  digestEnabled: true,
  pendingListingHours: 12,
  pendingReportHours: 12,
  pendingProofHours: 6,
  digestMinIntervalHours: 6,
};

export const adminDashboardApi = {
  getDashboard: async (): Promise<AdminDashboard> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return DEMO_DASHBOARD;
    return apiClient.get<AdminDashboard>("/admin/dashboard");
  },

  getAlertSettings: async (): Promise<AlertSettings> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return demoAlerts;
    return apiClient.get<AlertSettings>("/admin/settings/alerts");
  },

  updateAlertSettings: async (body: AlertSettings): Promise<AlertSettings> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoAlerts = body;
      return body;
    }
    const saved = await apiClient.put<AlertSettings | undefined>(
      "/admin/settings/alerts",
      body
    );
    return saved ?? body;
  },
};
