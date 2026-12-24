import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";

export interface SendWhatsAppOtpResponse {
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

export interface VerifyWhatsAppOtpResponse {
  isPhoneVerified: boolean;
}

/** WhatsApp OTP for the signed-in user's profile phone (never SMS). */
export const phoneVerificationApi = {
  sendOtp: async (): Promise<SendWhatsAppOtpResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return { expiresInSeconds: 600, resendAfterSeconds: 60 };
    }
    return apiClient.post<SendWhatsAppOtpResponse>("/auth/whatsapp-otp/send");
  },

  verifyOtp: async (code: string): Promise<VerifyWhatsAppOtpResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return { isPhoneVerified: true };
    }
    return apiClient.post<VerifyWhatsAppOtpResponse>(
      "/auth/whatsapp-otp/verify",
      { code }
    );
  },
};
