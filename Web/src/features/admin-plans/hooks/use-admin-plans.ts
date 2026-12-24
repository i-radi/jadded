"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";
import { publicConfigQueryKey } from "@/lib/config/public-config";
import { adminPlansApi } from "@/features/admin-plans/api/admin-plans-api";
import { adminPlansKeys } from "@/features/admin-plans/api/query-keys";
import type {
  FeatureFlags,
  UpdatePlanPayload,
} from "@/features/admin-plans/types";

export function useAdminPlans() {
  return useQuery({
    queryKey: adminPlansKeys.plans(),
    queryFn: () => adminPlansApi.listPlans(),
    meta: { silent: true },
  });
}

/** Errors (incl. STARTER_PLAN_PROTECTED) are rendered inside the edit dialog. */
export function useUpdatePlan() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdatePlanPayload }) =>
      adminPlansApi.updatePlan(id, body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminPlansKeys.plans() });
      // Public pricing / my-subscription caches show plan data too.
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      toast.success(t("toast.planUpdated"));
    },
  });
}

export function useFeatureFlags() {
  return useQuery({
    queryKey: adminPlansKeys.flags(),
    queryFn: () => adminPlansApi.getFeatureFlags(),
    meta: { silent: true },
  });
}

export function useUpdateFeatureFlags() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (body: FeatureFlags) => adminPlansApi.updateFeatureFlags(body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (_data, body) => {
      queryClient.setQueryData(adminPlansKeys.flags(), body);
      queryClient.invalidateQueries({ queryKey: publicConfigQueryKey });
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      toast.success(t("toast.flagsSaved"));
    },
  });
}
