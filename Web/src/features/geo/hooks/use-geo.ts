"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import { geoApi } from "@/features/geo/api/geo-api";
import { geoKeys } from "@/features/geo/api/query-keys";
import type { JoinGeoWaitlistPayload } from "@/features/geo/types";

export function useGeoCatalog() {
  return useQuery({
    queryKey: geoKeys.catalog(),
    queryFn: () => geoApi.getGeoCatalog(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useActiveGeo() {
  return useQuery({
    queryKey: geoKeys.active(),
    queryFn: () => geoApi.getActiveGeo(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useJoinGeoWaitlist() {
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: (payload: JoinGeoWaitlistPayload) =>
      geoApi.joinGeoWaitlist(payload),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (res) => {
      if (res.alreadyJoined) {
        toast.info(t("toast.waitlistAlreadyJoined"));
      } else {
        toast.success(t("toast.waitlistJoined"));
      }
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}
