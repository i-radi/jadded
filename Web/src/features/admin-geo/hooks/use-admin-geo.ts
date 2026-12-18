"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import { useI18n } from "@/hooks/use-i18n";
import { adminGeoApi } from "@/features/admin-geo/api/admin-geo-api";
import { adminGeoKeys } from "@/features/admin-geo/api/query-keys";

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
