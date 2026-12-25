"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";
import { getListingVideo } from "@/lib/api/listing-video";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";

/**
 * Nothing is requested or downloaded until the viewer taps. Starts muted, and
 * asks for a fresh URL once when playback fails (the signed URL expires).
 */
export function ListingVideoPlayer({
  listingId,
  title,
}: {
  listingId: string;
  title: string;
}) {
  const { lang, t } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const resumeAt = useRef(0);
  const retried = useRef(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setUrl((await getListingVideo(listingId)).url);
    } catch (cause) {
      setUrl(null);
      setError(getUserFriendlyErrorMessage(cause, lang));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Allowed without another tap: the player is muted.
    if (url) videoRef.current?.play?.()?.catch(() => {});
  }, [url]);

  const handleError = () => {
    if (retried.current) {
      setUrl(null);
      setError(t("video.playError"));
      return;
    }
    retried.current = true;
    resumeAt.current = videoRef.current?.currentTime ?? 0;
    void load();
  };

  return (
    <div className="space-y-2">
      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
        {url ? (
          <video
            ref={videoRef}
            src={url}
            controls
            muted
            playsInline
            preload="none"
            aria-label={title}
            className="size-full bg-black object-contain"
            onError={handleError}
            onPlaying={() => {
              retried.current = false;
            }}
            onLoadedMetadata={(event) => {
              if (resumeAt.current > 0) {
                event.currentTarget.currentTime = resumeAt.current;
                resumeAt.current = 0;
              }
            }}
          />
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              retried.current = false;
              void load();
            }}
            className="flex size-full min-h-11 flex-col items-center justify-center gap-2 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
              {loading ? (
                <Loader2 className="size-6 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-6 rtl:-scale-x-100" aria-hidden="true" />
              )}
            </span>
            {t("video.play")}
          </button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-start text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
