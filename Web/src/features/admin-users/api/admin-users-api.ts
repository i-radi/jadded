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

export const adminUsersApi = {
  listPaged: async (
    params: DataTableQueryParams
  ): Promise<PaginatedResponse<AdminUser>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyClientSideQuery(demoStore, params, [
        "fullName",
        "email",
        "phoneNumber",
        "showroomName",
      ]);
    }

    const qs = serializeTableQueryParams(params);
    return apiClient.get<PaginatedResponse<AdminUser>>(
      `/admin/users/paged?${qs}`
    );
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
