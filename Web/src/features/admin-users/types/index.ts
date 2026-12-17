import type { UserAccountType } from "@/types/common";

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  phoneNumber: string | null;
  isPhoneVerified: boolean;
  accountType: UserAccountType;
  showroomName: string | null;
  isVerifiedMerchant: boolean;
  merchantVerifiedAt: string | null;
  isActive: boolean;
  isBanned: boolean;
  createdAt: string;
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
