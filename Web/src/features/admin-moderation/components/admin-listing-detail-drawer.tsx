"use client";

import { ThumbnailImage } from "@/components/shared/thumbnail-image";
import { useEffect } from "react";
import { X } from "lucide-react";
import { AuditChangeDetails } from "@/components/shared/audit-change-details";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { formatDateTime, formatNumber } from "@/lib/i18n/format";
import type { WebTranslationKey } from "@/lib/i18n";
import { AdminListingVideo } from "@/features/admin-moderation/components/admin-listing-video";
import { resolveModerationMediaUrl } from "@/features/admin-moderation/api/admin-moderation-api";
import { LISTING_STATUS_LABELS } from "@/features/admin-moderation/components/admin-listing-columns";
import { getConditionLabelKey } from "@/features/admin-moderation/components/admin-moderation-columns";
import { useAdminListingDetail } from "@/features/admin-moderation/hooks/use-admin-moderation";

const REPORT_REASON_KEYS: Record<string, WebTranslationKey> = {
  FakePrice: "listings.report.reasonFakePrice",
  MisleadingCondition: "listings.report.reasonMisleadingCondition",
  DisguisedMerchant: "listings.report.reasonDisguisedMerchant",
  AlreadySold: "listings.report.reasonAlreadySold",
  Scam: "listings.report.reasonScam",
  Inappropriate: "listings.report.reasonInappropriate",
};

const REPORT_STATUS_KEYS: Record<string, WebTranslationKey> = {
  Open: "adminReports.statusOpen",
  Upheld: "adminReports.statusUpheld",
  Dismissed: "adminReports.statusDismissed",
};

function attributeEntries(raw: string): [string, unknown][] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? Object.entries(parsed)
      : [];
  } catch {
    return [];
  }
}

export function AdminListingDetailDrawer({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { lang, t } = useI18n();
  const { data, isLoading, isError, refetch } = useAdminListingDetail(id);
  const pick = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const date = (value?: string | null) =>
    value ? formatDateTime(value, lang) : "—";
  const count = (value?: number) =>
    value === undefined ? "—" : formatNumber(value, lang);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rows: [string, string][] = data
    ? [
        [t("adminModeration.colSeller"), data.sellerName],
        [t("adminListings.sellerEmail"), data.sellerEmail],
        [t("adminListings.sellerPhone"), data.sellerPhoneNumber ?? "—"],
        [
          t("adminListings.category"),
          pick(data.categoryNameAr, data.categoryNameEn),
        ],
        [
          t("adminListings.district"),
          `${pick(data.districtNameAr, data.districtNameEn)} - ${pick(
            data.governorateNameAr,
            data.governorateNameEn
          )}`,
        ],
        [t("adminListings.colCreatedAt"), date(data.createdAt)],
        [t("adminListings.approvedAt"), date(data.approvedAt)],
        [t("adminListings.firstPublishedAt"), date(data.firstPublishedAt)],
        [t("adminListings.expiresAt"), date(data.expiresAt)],
        [t("adminListings.soldAt"), date(data.soldAt)],
        [t("adminListings.views"), count(data.viewCount)],
        [t("adminListings.phoneClicks"), count(data.phoneClickCount)],
        [t("adminListings.whatsappClicks"), count(data.whatsAppClickCount)],
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-background/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-listing-drawer-title"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-s border-border bg-card shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <h2
            id="admin-listing-drawer-title"
            className="min-w-0 break-words text-start text-lg font-bold"
          >
            {data?.title ?? t("adminListings.detailTitle")}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            autoFocus
            onClick={onClose}
            aria-label={t("adminModeration.close")}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-start">
          {isLoading ? (
            <div className="h-40 animate-pulse rounded-lg bg-muted/40" />
          ) : isError || !data ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>{t("adminModeration.errorDetail")}</span>
                <Button size="sm" variant="outline" onClick={() => refetch()}>
                  {t("adminModeration.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">
                  {t(
                    LISTING_STATUS_LABELS[data.status] ??
                      "listings.statusApproved"
                  )}
                </Badge>
                {data.isDeleted ? (
                  <Badge variant="destructive">
                    {t("adminListings.statusDeleted")} {date(data.deletedAt)}
                  </Badge>
                ) : null}
                <Badge variant="outline">
                  {t(getConditionLabelKey(data.condition))}
                </Badge>
                <span dir="ltr" className="font-mono font-bold text-primary">
                  {formatNumber(data.priceEgp, lang)}{" "}
                  {t("adminCategories.egp")}
                </span>
              </div>

              {data.photos.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {data.photos.map((photo, index) => (
                    <ThumbnailImage
                      key={photo.storageKey}
                      thumbnailSrc={
                        photo.thumbnailUrl
                          ? resolveModerationMediaUrl(photo.thumbnailUrl)
                          : null
                      }
                      src={resolveModerationMediaUrl(photo.url)}
                      alt={`${data.title} ${index + 1}`}
                      className="aspect-square w-full rounded-lg border border-border object-cover"
                    />
                  ))}
                </div>
              ) : null}

              {data.hasVideo ? (
                <AdminListingVideo
                  listingId={data.id}
                  title={data.title}
                  durationSeconds={data.videoDurationSeconds}
                  sizeBytes={data.videoSizeBytes}
                />
              ) : null}

              <p dir="auto" className="whitespace-pre-wrap text-sm">
                {data.description}
              </p>
              {data.defectDescription ? (
                <p dir="auto" className="text-sm text-destructive">
                  {t("adminModeration.defectTitle")}: {data.defectDescription}
                </p>
              ) : null}
              {data.moderationNote ? (
                <p dir="auto" className="text-sm text-muted-foreground">
                  {t("adminListings.moderationNote")}: {data.moderationNote}
                </p>
              ) : null}

              <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                {[
                  ...rows,
                  ...attributeEntries(data.attributesJson).map(
                    ([key, value]): [string, string] => [key, String(value)]
                  ),
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="break-words">
                      <bdi>{value}</bdi>
                    </dd>
                  </div>
                ))}
              </dl>

              <section className="space-y-2">
                <h3 className="font-semibold">{t("adminListings.reports")}</h3>
                {data.reports.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("adminListings.noReports")}
                  </p>
                ) : (
                  data.reports.map((report) => (
                    <div
                      key={report.id}
                      className="space-y-1 rounded-lg border border-border p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">
                          {REPORT_STATUS_KEYS[report.status]
                            ? t(REPORT_STATUS_KEYS[report.status]!)
                            : report.status}
                        </Badge>
                        <span className="font-medium">
                          {REPORT_REASON_KEYS[report.reason]
                            ? t(REPORT_REASON_KEYS[report.reason]!)
                            : report.reason}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {report.reporterName} {date(report.createdAt)}
                        </span>
                      </div>
                      {report.details ? (
                        <p dir="auto">{report.details}</p>
                      ) : null}
                      {report.resolutionNote ? (
                        <p dir="auto" className="text-muted-foreground">
                          {report.resolutionNote}
                        </p>
                      ) : null}
                    </div>
                  ))
                )}
              </section>

              <section className="space-y-2">
                <h3 className="font-semibold">{t("adminListings.history")}</h3>
                {data.history.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("adminListings.noHistory")}
                  </p>
                ) : (
                  data.history.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-border p-3 text-sm"
                    >
                      <p className="break-all font-mono text-xs font-semibold">
                        {entry.action}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {entry.actorName ?? entry.actorId} ·{" "}
                        {date(entry.createdAt)}
                      </p>
                      <AuditChangeDetails entry={entry} />
                    </div>
                  ))
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
