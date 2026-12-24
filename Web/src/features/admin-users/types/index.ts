import type { UserAccountType } from "@/types/common";

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  phoneNumber: string | null;
  isPhoneVerified: boolean;
  isEmailVerified: boolean;
  accountType: UserAccountType;
  showroomName: string | null;
  isVerifiedMerchant: boolean;
  merchantVerifiedAt: string | null;
  isActive: boolean;
  isBanned: boolean;
  banReason?: string | null;
  bannedAt?: string | null;
  createdAt: string;
  /** Both null once the override has expired. */
  listingLimitOverride?: number | null;
  listingLimitOverrideUntil?: string | null;
  /** null = unlimited. */
  effectiveListingLimit?: number | null;
  usedListingSlots?: number;
  signupUtmSource?: string | null;
  signupUtmMedium?: string | null;
  signupUtmCampaign?: string | null;
  signupUtmContent?: string | null;
}

export interface BanUserBody {
  reason: string;
}

export interface UnbanUserBody {
  note?: string | null;
}

export interface UpdateUserRoleBody {
  role: "Admin" | "User";
  reason?: string | null;
}

export interface VerifyMerchantPayload {
  userId: string;
  verified: boolean;
  note?: string;
}

export interface ReclassifyMerchantPayload {
  userId: string;
  showroomName?: string;
  reason: string;
}

export interface SetListingLimitBody {
  limit: number;
  /** ISO date-time, in the future and at most 365 days ahead. */
  until: string;
  reason: string;
}
