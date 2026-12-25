"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import { useI18n } from "@/hooks/use-i18n";
import { adminGeoApi } from "@/features/admin-geo/api/admin-geo-api";
import { adminGeoKeys } from "@/features/admin-geo/api/query-keys";
import type {
  CreateDistrictPayload,
  DistrictFormPayload,
} from "@/features/admin-geo/types";

/**
 * Also drops the public geo caches so a new or edited district shows without a
 * reload. Keys are literals because features cannot import each other.
 */
function invalidateGeoCaches(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: adminGeoKeys.all });
  queryClient.invalidateQueries({ queryKey: ["geo"] });
  queryClient.invalidateQueries({ queryKey: ["listings", "active-geo"] });
}

export function useAdminGovernoratesPaged(params: DataTableQueryParams) {
  return useQuery({
    queryKey: adminGeoKeys.governoratesPaged(params),
    queryFn: () => adminGeoApi.listGovernoratesPaged(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminDistricts(governorateId: string | null) {
  return useQuery({
    queryKey: adminGeoKeys.districts(governorateId ?? ""),
    queryFn: () => adminGeoApi.listDistricts(governorateId ?? ""),
    enabled: Boolean(governorateId),
  });
}

export function useToggleGovernorate() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminGeoApi.toggleGovernorate(id, isActive),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: adminGeoKeys.all });
      toast.success(
        updated.isActive
          ? t("toast.geoGovernorateActivated")
          : t("toast.geoGovernorateDeactivated")
      );
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useToggleDistrict() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminGeoApi.toggleDistrict(id, isActive),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: adminGeoKeys.all });
      toast.success(
        updated.isActive
          ? t("toast.geoDistrictActivated")
          : t("toast.geoDistrictDeactivated")
      );
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

// Errors are rendered inside the district dialog, so no global or local toast.
export function useCreateDistrict() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (payload: CreateDistrictPayload) =>
      adminGeoApi.createDistrict(payload),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      invalidateGeoCaches(queryClient);
      toast.success(t("toast.geoDistrictCreated"));
    },
  });
}

export function useUpdateDistrict() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: DistrictFormPayload }) =>
      adminGeoApi.updateDistrict(id, body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      invalidateGeoCaches(queryClient);
      toast.success(t("toast.geoDistrictUpdated"));
    },
  });
}
