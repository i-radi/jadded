export type ReportReasonType =
  | "FakePrice"
  | "MisleadingCondition"
  | "DisguisedMerchant"
  | "AlreadySold"
  | "Scam"
  | "Inappropriate";

export type ReportStatusType = "Open" | "Upheld" | "Dismissed";

export interface AdminReportSummary {
  id: string;
  listingId: string;
  listingTitle: string;
  listingStatus: string;
  sellerId: string;
  sellerName: string;
  reporterId: string;
  reporterName: string;
  reason: ReportReasonType;
  details: string | null;
  status: ReportStatusType;
  openReportsCount: number;
  resolutionNote: string | null;
  createdAt: string;
}

export interface ResolveReportsBody {
  note?: string | null;
}

export interface ResolveReportsResponse {
  listingId: string;
  resolvedCount: number;
  listingStatus: string;
}
