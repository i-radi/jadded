"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { ListingVideoPlayer } from "@/components/shared/listing-video-player";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";
import { formatNumber } from "@/lib/i18n/format";
import { useRemoveListingVideo } from "@/features/admin-moderation/hooks/use-admin-moderation";

interface AdminListingVideoProps {
  listingId: string;
  title: string;
  durationSeconds?: number | null;
  sizeBytes?: number | null;
}

/** Playback and "Remove video" (R72). The listing's status does not change. */
export function AdminListingVideo({
  listingId,
  title,
  durationSeconds,
  sizeBytes,
}: AdminListingVideoProps) {
  const { lang, t } = useI18n();
  const remove = useRemoveListingVideo();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  const facts = [
    durationSeconds
      ? t("video.seconds").replace(
          "{seconds}",
          formatNumber(Math.round(durationSeconds), lang)
        )
      : null,
    sizeBytes
      ? t("video.megabytes").replace(
          "{mb}",
          formatNumber(Math.round((sizeBytes / (1024 * 1024)) * 10) / 10, lang)
        )
      : null,
  ].filter(Boolean);

  const confirm = () => {
    if (reason.trim().length < 5) {
      setReasonError(t("val.moderationNoteMin"));
      return;
    }
    remove.mutate({ id: listingId, reason: reason.trim() });
  };

  if (remove.isSuccess) {
    return (
      <p className="text-sm text-muted-foreground">{t("video.removed")}</p>
    );
  }

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">
        {t("video.badge")}
        {facts.length > 0 ? (
          <span className="ms-2 text-xs font-normal text-muted-foreground">
            {facts.join(" · ")}
          </span>
        ) : null}
      </h3>
      <ListingVideoPlayer listingId={listingId} title={title} />
      {asking ? (
        <div className="space-y-2">
          <Label htmlFor="video-remove-reason">{t("video.removeReason")}</Label>
          <textarea
            id="video-remove-reason"
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonError(null);
            }}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {reasonError ? (
            <p className="text-xs text-destructive">{reasonError}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              disabled={remove.isPending}
              onClick={confirm}
            >
              {remove.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              {t("video.removeConfirm")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={remove.isPending}
              onClick={() => setAsking(false)}
            >
              {t("account.cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => setAsking(true)}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {t("video.remove")}
        </Button>
      )}
    </section>
  );
}
