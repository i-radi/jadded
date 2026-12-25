"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";
import { adminDashboardApi } from "@/features/admin-dashboard/api/admin-dashboard-api";
import type { AlertSettings } from "@/features/admin-dashboard/types";

const KEYS = {
  dashboard: ["admin-dashboard", "kpis"] as const,
  alerts: ["admin-dashboard", "alerts"] as const,
};

export function useAdminDashboardKpis() {
  return useQuery({
    queryKey: KEYS.dashboard,
    queryFn: adminDashboardApi.getDashboard,
  });
}

export function useAlertSettings() {
  return useQuery({
    queryKey: KEYS.alerts,
    queryFn: adminDashboardApi.getAlertSettings,
  });
}

export function useUpdateAlertSettings() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (body: AlertSettings) =>
      adminDashboardApi.updateAlertSettings(body),
    // The card shows the error itself.
    meta: { skipGlobalErrorToast: true },
    onSuccess: (saved) => {
      queryClient.setQueryData(KEYS.alerts, saved);
      // Thresholds decide what the snapshot counts as overdue.
      void queryClient.invalidateQueries({ queryKey: KEYS.dashboard });
      toast.success(t("adminDashboard.alertsSaved"));
    },
  });
}
