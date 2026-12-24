export type ManualProofStatus = "Pending" | "Approved" | "Rejected";
export type ManualProofMethod = "InstaPay" | "VodafoneCash";

export interface AdminManualProof {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string | null;
  planCode: string;
  planNameAr: string;
  planNameEn: string;
  method: ManualProofMethod;
  amountEgp: number;
  referenceNumber: string;
  screenshotUrl: string;
  status: ManualProofStatus;
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

/** `GET` / `PUT /admin/settings/payments` */
export interface PaymentSettings {
  instaPayAddress: string;
  instaPayBeneficiary: string;
  vodafoneCashNumber: string;
  manualReviewSlaTextAr: string;
  manualReviewSlaTextEn: string;
}
