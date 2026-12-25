"use client";

import { ThumbnailImage } from "@/components/shared/thumbnail-image";
import { useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Loader2,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";
import { AdminListingVideo } from "@/features/admin-moderation/components/admin-listing-video";
import { resolveModerationMediaUrl } from "@/features/admin-moderation/api/admin-moderation-api";
import {
  useApproveListing,
  useModerationListingDetail,
  useRejectListing,
  useRequestListingRevision,
} from "@/features/admin-moderation/hooks/use-admin-moderation";
import type { ModerationQueueItem } from "@/features/admin-moderation/types";
import { formatNumber } from "@/lib/i18n/format";

interface ModerationReviewDrawerProps {
  item: ModerationQueueItem;
  onClose: () => void;
}

function parseAttributes(
  rawJson?: string
): Array<[string, string | number | boolean]> {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return [];
    }
    return Object.entries(parsed as Record<string, string | number | boolean>);
  } catch {
    return [];
  }
}

export function ModerationReviewDrawer({
  item,
  onClose,
}: ModerationReviewDrawerProps) {
  const { lang, t } = useI18n();
  const { data: detail, isLoading, isError, refetch } =
    useModerationListingDetail(item.id);

  const approveMutation = useApproveListing();
  const revisionMutation = useRequestListingRevision();
  const rejectMutation = useRejectListing();

  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  const isBusy =
    approveMutation.isPending ||
    revisionMutation.isPending ||
    rejectMutation.isPending;

  const handleApprove = async () => {
    setNoteError(null);
    await approveMutation.mutateAsync({
      id: item.id,
      body: { note: note.trim() || null },
    });
    onClose();
  };

  const handleNeedsRevision = async () => {
    const trimmed = note.trim();
    if (trimmed.length < 5) {
      setNoteError(t("val.moderationNoteMin"));
      return;
    }
    setNoteError(null);
    await revisionMutation.mutateAsync({ id: item.id, note: trimmed });
    onClose();
  };

  const handleReject = async () => {
    const trimmed = note.trim();
    if (trimmed.length < 5) {
      setNoteError(t("val.moderationNoteMin"));
      return;
    }
    setNoteError(null);
    await rejectMutation.mutateAsync({ id: item.id, note: trimmed });
    onClose();
  };

  const attributes = parseAttributes(detail?.attributesJson);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-background/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="moderation-drawer-title"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-s border-border bg-card shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4">
          <div className="space-y-1 text-start">
            <h2
              id="moderation-drawer-title"
              className="text-lg font-bold text-foreground"
            >
              {t("adminModeration.drawerTitle")} — {item.title}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{item.sellerName}</span>
              {item.sellerIsVerifiedMerchant ? (
                <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px]">
                  <BadgeCheck className="size-3 text-primary" />
                  {t("auth.verifiedMerchant")}
                </Badge>
              ) : null}
              <span>•</span>
              <span>
                {lang === "ar" ? item.categoryNameAr : item.categoryNameEn}
              </span>
              <span>•</span>
              <span>
                {lang === "ar" ? item.districtNameAr : item.districtNameEn}
              </span>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("adminModeration.close")}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4 text-start">
          {isLoading ? (
            <div className="space-y-3">
              <div className="h-40 animate-pulse rounded-lg bg-muted/40" />
              <div className="h-24 animate-pulse rounded-lg bg-muted/40" />
            </div>
          ) : isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex items-center justify-between gap-3">
                <span>{t("adminModeration.errorDetail")}</span>
                <Button size="sm" variant="outline" onClick={() => refetch()}>
                  {t("adminModeration.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : detail ? (
            <>
              {detail.photos.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {t("adminModeration.photosTitle")} ({detail.photos.length})
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {detail.photos.map((photo, idx) => (
                      <div
                        key={photo.storageKey}
                        className="aspect-square overflow-hidden rounded-lg border border-border bg-muted"
                      >
                        <ThumbnailImage
                          thumbnailSrc={
                            photo.thumbnailUrl
                              ? resolveModerationMediaUrl(photo.thumbnailUrl)
                              : null
                          }
                          src={resolveModerationMediaUrl(photo.url)}
                          alt={`${detail.title} ${idx + 1}`}
                          className="size-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {detail.hasVideo ? (
                <AdminListingVideo
                  listingId={detail.id}
                  title={detail.title}
                  durationSeconds={detail.videoDurationSeconds}
                  sizeBytes={detail.videoSizeBytes}
                />
              ) : null}

              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-background p-3">
                <span dir="ltr" className="font-mono text-lg font-bold text-primary">
                  {formatNumber(detail.priceEgp, lang)} {t("adminCategories.egp")}
                </span>
                <Badge variant="outline">{detail.condition}</Badge>
                {detail.isNegotiable ? (
                  <Badge variant="secondary">
                    {t("listings.negotiableLabel")}
                  </Badge>
                ) : null}
                {detail.hasDelivery ? (
                  <Badge variant="secondary">
                    {t("listings.hasDeliveryLabel")}
                  </Badge>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">
                  {t("adminModeration.descriptionTitle")}
                </p>
                <p className="whitespace-pre-wrap text-sm text-foreground">
                  {detail.description}
                </p>
              </div>

              {detail.condition === "NeedsMaintenance" &&
              detail.defectDescription ? (
                <Alert variant="destructive">
                  <AlertTriangle className="size-4" />
                  <AlertDescription>
                    <strong>{t("adminModeration.defectTitle")}:</strong>{" "}
                    {detail.defectDescription}
                  </AlertDescription>
                </Alert>
              ) : null}

              {attributes.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {t("adminModeration.attributesTitle")}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {attributes.map(([key, val]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-1.5 text-xs"
                      >
                        <span className="font-medium text-muted-foreground">
                          {key}
                        </span>
                        <span className="font-mono text-foreground">
                          {String(val)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="space-y-3 border-t border-border bg-muted/20 px-6 py-4 text-start">
          <div className="space-y-1.5">
            <Label htmlFor="mod-note">{t("adminModeration.noteLabel")}</Label>
            <textarea
              id="mod-note"
              rows={2}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (noteError) setNoteError(null);
              }}
              placeholder={t("adminModeration.notePlaceholder")}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {noteError ? (
              <p className="text-start text-xs text-destructive">{noteError}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={isBusy}
              onClick={() => void handleReject()}
            >
              {rejectMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <XCircle className="size-4" />
              )}
              {t("adminModeration.rejectBtn")}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => void handleNeedsRevision()}
            >
              {revisionMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RotateCcw className="size-4" />
              )}
              {t("adminModeration.needsRevisionBtn")}
            </Button>

            <Button
              type="button"
              disabled={isBusy}
              onClick={() => void handleApprove()}
            >
              {approveMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {t("adminModeration.approveBtn")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
