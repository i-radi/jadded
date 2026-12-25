import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import {
  applyClientSideQuery,
  serializeTableQueryParams,
  type DataTableQueryParams,
} from "@/lib/table/table-contract";
import type { PaginatedResponse } from "@/types/common";
import type {
  AdminUser,
  BanUserBody,
  ReclassifyMerchantPayload,
  SetListingLimitBody,
  UnbanUserBody,
  UpdateUserRoleBody,
  VerifyMerchantPayload,
} from "@/features/admin-users/types";

const DEMO_ADMIN_USERS: AdminUser[] = [
  {
    id: "u-demo-1",
    fullName: "أحمد محمود",
    email: "ahmed@jadded.eg",
    role: "User",
    phoneNumber: "+201012345678",
    isPhoneVerified: false,
    isEmailVerified: true,
    accountType: "Individual",
    showroomName: null,
    isVerifiedMerchant: false,
    merchantVerifiedAt: null,
    isActive: true,
    isBanned: false,
    banReason: null,
    bannedAt: null,
    createdAt: "2026-12-10T10:00:00Z",
    signupUtmSource: "facebook",
    signupUtmMedium: "cpc",
    signupUtmCampaign: "launch",
  },
  {
    id: "u-demo-2",
    fullName: "معرض المعادي للأجهزة",
    email: "maadi.store@jadded.eg",
    role: "User",
    phoneNumber: "+201112345678",
    isPhoneVerified: true,
    isEmailVerified: true,
    accountType: "Merchant",
    showroomName: "معرض المعادي للأجهزة المنزلية",
    isVerifiedMerchant: true,
    merchantVerifiedAt: "2026-12-12T12:00:00Z",
    isActive: true,
    isBanned: false,
    banReason: null,
    bannedAt: null,
    createdAt: "2026-12-09T08:00:00Z",
  },
];

let demoStore = [...DEMO_ADMIN_USERS];

function updateDemoUser(id: string, patch: Partial<AdminUser>): AdminUser {
  demoStore = demoStore.map((u) => (u.id === id ? { ...u, ...patch } : u));
  const updated = demoStore.find((u) => u.id === id);
  if (!updated) throw new Error("User not found");
  return updated;
}

export const adminUsersApi = {
  listPaged: async (
    params: DataTableQueryParams
  ): Promise<PaginatedResponse<AdminUser>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      // The API names the campaign filters differently from the DTO fields.
      const demoFields: Record<string, string> = {
        utmSource: "signupUtmSource",
        utmCampaign: "signupUtmCampaign",
      };
      const filters = params.filters.map((rule) => ({
        ...rule,
        field: demoFields[rule.field] ?? rule.field,
      }));
      return applyClientSideQuery(demoStore, { ...params, filters }, [
        "fullName",
        "email",
        "phoneNumber",
        "showroomName",
      ]);
    }

    return apiClient.get<PaginatedResponse<AdminUser>>("/admin/users/paged", {
      query: serializeTableQueryParams(params),
    });
  },

  verifyMerchant: async ({
    userId,
    verified,
    note,
  }: VerifyMerchantPayload): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoStore = demoStore.map((u) =>
        u.id === userId
          ? {
              ...u,
              isVerifiedMerchant: verified,
              merchantVerifiedAt: verified ? new Date().toISOString() : null,
            }
          : u
      );
      const updated = demoStore.find((u) => u.id === userId);
      if (!updated) throw new Error("User not found");
      return updated;
    }

    return apiClient.post<AdminUser>(
      `/admin/users/${userId}/verify-merchant`,
      { verified, note }
    );
  },

  reclassifyMerchant: async ({
    userId,
    showroomName,
    reason,
  }: ReclassifyMerchantPayload): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoStore = demoStore.map((u) =>
        u.id === userId
          ? {
              ...u,
              accountType: "Merchant",
              showroomName: showroomName || u.showroomName || "معرض مستعمل",
              isVerifiedMerchant: false,
              merchantVerifiedAt: null,
            }
          : u
      );
      const updated = demoStore.find((u) => u.id === userId);
      if (!updated) throw new Error("User not found");
      return updated;
    }

    return apiClient.post<AdminUser>(
      `/admin/users/${userId}/reclassify-merchant`,
      { showroomName, reason }
    );
  },

  banUser: async (id: string, body: BanUserBody): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoStore = demoStore.map((u) =>
        u.id === id
          ? {
              ...u,
              isBanned: true,
              isActive: false,
              banReason: body.reason,
              bannedAt: new Date().toISOString(),
            }
          : u
      );
      const updated = demoStore.find((u) => u.id === id);
      if (!updated) throw new Error("User not found");
      return updated;
    }

    return apiClient.post<AdminUser>(`/admin/users/${id}/ban`, body);
  },

  unbanUser: async (
    id: string,
    body?: UnbanUserBody
  ): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoStore = demoStore.map((u) =>
        u.id === id
          ? {
              ...u,
              isBanned: false,
              isActive: true,
              banReason: null,
              bannedAt: null,
            }
          : u
      );
      const updated = demoStore.find((u) => u.id === id);
      if (!updated) throw new Error("User not found");
      return updated;
    }

    return apiClient.post<AdminUser>(`/admin/users/${id}/unban`, body ?? {});
  },

  /** `POST /admin/users/{id}/delete-account` (R57): deletion on request. */
  deleteAccount: async (id: string, reason: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoStore = demoStore.filter((u) => u.id !== id);
      return;
    }
    await apiClient.post(`/admin/users/${id}/delete-account`, { reason });
  },

  setListingLimit: async (
    id: string,
    body: SetListingLimitBody
  ): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return updateDemoUser(id, {
        listingLimitOverride: body.limit,
        listingLimitOverrideUntil: body.until,
        effectiveListingLimit: body.limit,
      });
    }

    return apiClient.put<AdminUser>(`/admin/users/${id}/listing-limit`, body);
  },

  clearListingLimit: async (id: string, reason?: string): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return updateDemoUser(id, {
        listingLimitOverride: null,
        listingLimitOverrideUntil: null,
      });
    }

    return apiClient.delete<AdminUser>(`/admin/users/${id}/listing-limit`, {
      body: reason ? { reason } : undefined,
    });
  },

  reclassifyIndividual: async (
    id: string,
    reason: string
  ): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return updateDemoUser(id, {
        accountType: "Individual",
        showroomName: null,
        isVerifiedMerchant: false,
        merchantVerifiedAt: null,
      });
    }

    return apiClient.post<AdminUser>(
      `/admin/users/${id}/reclassify-individual`,
      { reason }
    );
  },

  verifyPhone: async (id: string, reason: string): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return updateDemoUser(id, { isPhoneVerified: true });
    }
    return apiClient.post<AdminUser>(`/admin/users/${id}/verify-phone`, {
      reason,
    });
  },

  clearPhone: async (id: string, reason: string): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return updateDemoUser(id, { phoneNumber: null, isPhoneVerified: false });
    }
    return apiClient.post<AdminUser>(`/admin/users/${id}/clear-phone`, {
      reason,
    });
  },

  updateUserRole: async (
    id: string,
    body: UpdateUserRoleBody
  ): Promise<AdminUser> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoStore = demoStore.map((u) =>
        u.id === id ? { ...u, role: body.role } : u
      );
      const updated = demoStore.find((u) => u.id === id);
      if (!updated) throw new Error("User not found");
      return updated;
    }

    return apiClient.post<AdminUser>(`/admin/users/${id}/role`, body);
  },
};
