"use client";

import { useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { compressImage, toImageErrorKey } from "@/lib/images/compress-image";
import { useI18n } from "@/hooks/use-i18n";
import {
  resolveListingMediaUrl,
  uploadListingMedia,
} from "@/features/listings/api/listings-api";
import type { ListingPhotoItem } from "@/features/listings/types";

type PhotoStatus = "waiting" | "processing" | "done" | "failed";

const STATUS_KEYS = {
  waiting: "listings.photoStatusWaiting",
  processing: "listings.photoStatusProcessing",
  done: "listings.photoStatusDone",
  failed: "listings.photoStatusFailed",
} as const;

interface PhotoDropzoneProps {
  value: ListingPhotoItem[];
  onChange: (photos: ListingPhotoItem[]) => void;
  minPhotos?: number;
  maxPhotos?: number;
  disabled?: boolean;
  error?: string;
  /** `true` while picked photos are being prepared and uploaded. */
  onBusyChange?: (busy: boolean) => void;
}

function normalizePhotos(items: ListingPhotoItem[]): ListingPhotoItem[] {
  if (items.length === 0) return [];
  const hasCover = items.some((p) => p.isCover);
  return items.map((item, idx) => ({
    ...item,
    sortOrder: idx,
    isCover: hasCover ? item.isCover : idx === 0,
  }));
}

export function PhotoDropzone({
  value,
  onChange,
  minPhotos = 3,
  maxPhotos = 8,
  disabled = false,
  error,
  onBusyChange,
}: PhotoDropzoneProps) {
  const { lang, t } = useI18n();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [queue, setQueue] = useState<{ name: string; status: PhotoStatus }[]>(
    []
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled || isUploading) return;
    setLocalError(null);

    const files = Array.from(fileList);
    if (value.length + files.length > maxPhotos) {
      setLocalError(
        t("listings.errMaxPhotos").replace("{max}", String(maxPhotos))
      );
      return;
    }

    setIsUploading(true);
    onBusyChange?.(true);
    setQueue(files.map((file) => ({ name: file.name, status: "waiting" })));
    const setStatus = (index: number, status: PhotoStatus) =>
      setQueue((items) =>
        items.map((item, idx) => (idx === index ? { ...item, status } : item))
      );

    try {
      // One at a time: decoding several large photos at once exhausts phone memory.
      const ready: File[] = [];
      const failures: string[] = [];
      for (const [index, file] of files.entries()) {
        setStatus(index, "processing");
        // Let the browser paint the progress before the next heavy step.
        await new Promise((resolve) => setTimeout(resolve, 0));
        try {
          ready.push(await compressImage(file));
          setStatus(index, "done");
        } catch (err) {
          failures.push(`${file.name}: ${t(toImageErrorKey(err))}`);
          setStatus(index, "failed");
        }
      }
      if (failures.length > 0) setLocalError(failures.join("\n"));
      if (ready.length === 0) return;

      const response = await uploadListingMedia(ready);
      const added: ListingPhotoItem[] = response.files.map((uploaded, idx) => ({
        ...uploaded,
        sortOrder: value.length + idx,
        isCover: value.length === 0 && idx === 0,
      }));
      onChange(normalizePhotos([...value, ...added]));
    } catch (err) {
      setLocalError(getUserFriendlyErrorMessage(err, lang));
    } finally {
      setIsUploading(false);
      setQueue([]);
      onBusyChange?.(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleSetCover = (index: number) => {
    onChange(
      value.map((item, idx) => ({
        ...item,
        isCover: idx === index,
      }))
    );
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= value.length) return;
    const copy = [...value];
    const [moved] = copy.splice(fromIndex, 1);
    if (!moved) return;
    copy.splice(toIndex, 0, moved);
    onChange(normalizePhotos(copy));
  };

  const handleRemove = (index: number) => {
    const remaining = value.filter((_, idx) => idx !== index);
    onChange(normalizePhotos(remaining));
  };

  const displayedError = localError ?? error;

  return (
    <div className="space-y-3 text-start">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => {
          if (!disabled && !isUploading) inputRef.current?.click();
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled && !isUploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border bg-muted/20 hover:bg-muted/40"
        } ${disabled || isUploading ? "pointer-events-none opacity-60" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          disabled={disabled || isUploading}
          onChange={(e) => void handleFiles(e.target.files)}
        />

        {isUploading ? (
          <>
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-foreground" aria-live="polite">
              {queue.some((item) => item.status === "processing" || item.status === "waiting")
                ? t("listings.preparingPhoto")
                    .replace(
                      "{current}",
                      String(
                        Math.min(
                          queue.length,
                          queue.filter((item) => item.status === "done" || item.status === "failed").length + 1
                        )
                      )
                    )
                    .replace("{total}", String(queue.length))
                : t("listings.uploading")}
            </p>
            <ul className="w-full max-w-xs space-y-1 text-xs text-muted-foreground">
              {queue.map((item, index) => (
                <li key={index} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate" dir="ltr">
                    {item.name}
                  </span>
                  <span
                    className={
                      item.status === "failed" ? "shrink-0 text-destructive" : "shrink-0"
                    }
                  >
                    {t(STATUS_KEYS[item.status])}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <ImagePlus className="size-8 text-primary" />
            <p className="text-sm font-medium text-foreground">
              {t("listings.dropzoneTitle")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("listings.dropzoneHint")
                .replace("{min}", String(minPhotos))
                .replace("{max}", String(maxPhotos))}
            </p>
            <Button type="button" size="sm" variant="outline" className="mt-1">
              {t("listings.selectPhotosBtn")}
            </Button>
          </>
        )}
      </div>

      {displayedError ? (
        <Alert variant="destructive">
          <AlertDescription className="break-words whitespace-pre-line">
            {displayedError}
          </AlertDescription>
        </Alert>
      ) : null}

      {value.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {value.map((photo, index) => (
            <div
              key={photo.storageKey}
              className="group relative overflow-hidden rounded-lg border border-border bg-card"
            >
              <div className="aspect-square w-full overflow-hidden bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element -- Dynamic R2/object-URL listing images */}
                <img
                  src={resolveListingMediaUrl(photo.url)}
                  alt={`Listing photo ${index + 1}`}
                  className="size-full object-cover"
                />
              </div>

              {photo.isCover ? (
                <Badge className="absolute start-2 top-2 gap-1">
                  <Star className="size-3 fill-current" />
                  <span>{t("listings.coverBadge")}</span>
                </Badge>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border p-1.5">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    disabled={disabled || isUploading || index === 0}
                    onClick={() => handleMove(index, index - 1)}
                    aria-label={t("listings.movePrev")}
                  >
                    <ChevronLeft className="size-3.5 rtl:rotate-180" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    disabled={disabled || isUploading || index === value.length - 1}
                    onClick={() => handleMove(index, index + 1)}
                    aria-label={t("listings.moveNext")}
                  >
                    <ChevronRight className="size-3.5 rtl:rotate-180" />
                  </Button>
                </div>

                <div className="flex items-center gap-1">
                  {!photo.isCover ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-1.5 text-[11px]"
                      disabled={disabled || isUploading}
                      onClick={() => handleSetCover(index)}
                    >
                      {t("listings.setCoverBtn")}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-7 text-destructive hover:text-destructive"
                    disabled={disabled || isUploading}
                    onClick={() => handleRemove(index)}
                    aria-label={t("listings.removePhoto")}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
