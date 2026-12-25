"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Trash2, Video } from "lucide-react";
import { ListingVideoPlayer } from "@/components/shared/listing-video-player";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import {
  checkVideoFile,
  VIDEO_ACCEPT,
  type VideoFileProblem,
} from "@/lib/media/video";
import { uploadListingVideo } from "@/features/listings/api/listings-api";

const PROBLEM_KEYS = {
  type: "err.videoTypeNotAllowed",
  size: "video.errTooLarge",
  duration: "video.errTooLong",
} as const satisfies Record<VideoFileProblem, string>;

interface VideoFieldProps {
  /** `undefined` = unchanged, `null` = remove, otherwise a new upload. */
  value: string | null | undefined;
  onChange: (videoId: string | null | undefined) => void;
  /** Set when the listing being edited already has a video. */
  savedListingId: string | null;
  title: string;
  /** The category allows a new video. */
  canUpload: boolean;
  /** Kept mounted while hidden, so a finished upload survives a category change. */
  hidden: boolean;
  disabled?: boolean;
  onBusyChange: (busy: boolean) => void;
}

export function VideoField({
  value,
  onChange,
  savedListingId,
  title,
  canUpload,
  hidden,
  disabled = false,
  onBusyChange,
}: VideoFieldProps) {
  const { lang, t } = useI18n();
  const { config } = usePublicConfig();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const upload = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => () => upload.current?.abort(), []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );

  if (hidden) return null;

  const limits = {
    maxSeconds: config.videoMaxSeconds,
    maxMb: config.videoMaxMb,
  };
  const withLimits = (text: string) =>
    text
      .replace("{seconds}", String(limits.maxSeconds))
      .replace("{mb}", String(limits.maxMb));
  const hasNew = typeof value === "string";
  const showsSaved = value === undefined && savedListingId !== null;

  const setUploading = (next: boolean) => {
    setBusy(next);
    onBusyChange(next);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const controller = new AbortController();
    upload.current = controller;
    setUploading(true);
    try {
      const problem = await checkVideoFile(file, limits);
      if (problem) {
        setError(withLimits(t(PROBLEM_KEYS[problem])));
        return;
      }
      const result = await uploadListingVideo(file, controller.signal);
      if (controller.signal.aborted) return;
      setPreview(URL.createObjectURL(file));
      onChange(result.videoId);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(getUserFriendlyErrorMessage(cause, lang));
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <Label htmlFor="listing-video">{t("video.fieldLabel")}</Label>
      <p className="text-start text-xs text-muted-foreground">
        {withLimits(t("video.limitsHint"))}
      </p>
      <Alert variant="warning">
        <AlertDescription className="space-y-1 opacity-100">
          <p>{t("video.privacyWarning")}</p>
          <p>{t("video.hevcHint")}</p>
        </AlertDescription>
      </Alert>

      {showsSaved ? (
        <ListingVideoPlayer listingId={savedListingId} title={title} />
      ) : hasNew && preview ? (
        <video
          src={preview}
          controls
          muted
          playsInline
          preload="metadata"
          aria-label={title}
          className="aspect-video w-full rounded-xl border border-border bg-black object-contain"
        />
      ) : null}

      <input
        ref={inputRef}
        id="listing-video"
        type="file"
        accept={VIDEO_ACCEPT}
        className="sr-only"
        disabled={disabled || busy || !canUpload}
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          // The same file can be picked again after an error.
          event.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        {canUpload ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Video className="size-4" aria-hidden="true" />
            )}
            {busy
              ? t("video.uploading")
              : hasNew || showsSaved
                ? t("video.replace")
                : t("video.add")}
          </Button>
        ) : null}
        {busy || hasNew || showsSaved ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 text-muted-foreground hover:text-destructive"
            disabled={disabled}
            onClick={() => {
              if (busy) {
                upload.current?.abort();
                return;
              }
              setPreview(null);
              setError(null);
              onChange(savedListingId ? null : undefined);
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {busy ? t("account.cancel") : t("video.remove")}
          </Button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-start text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
