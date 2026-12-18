"use client";

import { MapPin, Power, Users, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useAdminDistricts,
  useToggleDistrict,
} from "@/features/admin-geo/hooks/use-admin-geo";
import type { AdminGovernorate } from "@/features/admin-geo/types";
import { useI18n } from "@/hooks/use-i18n";

interface AdminDistrictsDrawerProps {
  governorate: AdminGovernorate;
  onClose: () => void;
}

export function AdminDistrictsDrawer({
  governorate,
  onClose,
}: AdminDistrictsDrawerProps) {
  const { t } = useI18n();
  const { data: districts, isLoading, isError, refetch } = useAdminDistricts(
    governorate.id
  );
  const toggleDistrictMutation = useToggleDistrict();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-background/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="districts-drawer-title"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-s border-border bg-card shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4">
          <div className="space-y-1 text-start">
            <h2
              id="districts-drawer-title"
              className="flex items-center gap-2 text-lg font-bold text-foreground"
            >
              <MapPin className="size-5 text-primary" />
              <span>
                {t("adminGeo.drawerTitle")} — {governorate.nameAr} (
                {governorate.nameEn})
              </span>
            </h2>
            <p className="text-xs text-muted-foreground">
              {t("adminGeo.drawerSubtitle")}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("adminGeo.close")}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
          {isLoading ? (
            <div className="space-y-2">
              <div className="h-16 animate-pulse rounded-lg border border-border bg-muted/40" />
              <div className="h-16 animate-pulse rounded-lg border border-border bg-muted/40" />
              <div className="h-16 animate-pulse rounded-lg border border-border bg-muted/40" />
            </div>
          ) : isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex items-center justify-between gap-3">
                <span>{t("adminGeo.errorDistricts")}</span>
                <Button size="sm" variant="outline" onClick={() => refetch()}>
                  {t("adminGeo.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : !districts || districts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("adminGeo.emptyDistricts")}
            </p>
          ) : (
            districts.map((district) => (
              <div
                key={district.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-3"
              >
                <div className="space-y-1 text-start">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">
                      {district.nameAr}
                    </span>
                    <span className="text-xs text-muted-foreground" dir="ltr">
                      {district.nameEn}
                    </span>
                    <Badge variant={district.isActive ? "default" : "secondary"}>
                      {district.isActive
                        ? t("adminGeo.statusActive")
                        : t("adminGeo.statusComingSoon")}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Users className="size-3.5" />
                    <span>
                      {district.waitlistCount} {t("adminGeo.waitlistRequests")}
                    </span>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant={district.isActive ? "outline" : "default"}
                  disabled={toggleDistrictMutation.isPending}
                  onClick={() =>
                    toggleDistrictMutation.mutate({
                      id: district.id,
                      isActive: !district.isActive,
                    })
                  }
                >
                  <Power className="size-3.5" />
                  {district.isActive
                    ? t("adminGeo.deactivate")
                    : t("adminGeo.activate")}
                </Button>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end border-t border-border px-6 py-3">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("adminGeo.close")}
          </Button>
        </div>
      </div>
    </div>
  );
}
