export type DashboardPeriodKey = "today" | "last7" | "last30";

export interface DashboardPeriod {
  from: string;
  to: string;
  newUsers: number;
  contactReveals: number;
  uniqueContacts: number;
  /** `share` is null for an empty cohort: nothing to measure yet. */
  contactedWithin7d: { cohort: number; contacted: number; share: number | null };
  waitlist: number;
  utm: { source: string; count: number }[];
}

export interface AdminDashboard {
  generatedAt: string;
  timeZone: string;
  /** `null` until contact tracking has started. */
  trackingSince: string | null;
  snapshot: {
    activeIndividual: number;
    activeMerchant: number;
    /** Fraction 0..1, null when there are no active listings. */
    merchantShare: number | null;
    awaitingReview: number;
    oldestReviewEnteredAt: string | null;
    overdueListings: number;
    overdueReports: number;
    overdueProofs: number;
  };
  periods: Record<DashboardPeriodKey, DashboardPeriod>;
}

export interface AlertSettings {
  digestEnabled: boolean;
  pendingListingHours: number;
  pendingReportHours: number;
  pendingProofHours: number;
  digestMinIntervalHours: number;
}
