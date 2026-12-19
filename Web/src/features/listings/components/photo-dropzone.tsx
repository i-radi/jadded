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
import { useI18n } from "@/hooks/use-i18n";
import {
  resolveListingMediaUrl,
  uploadListingMedia,
} from "@/features/listings/api/listings-api";
import type { ListingPhotoItem } from "@/features/listings/types";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

interface PhotoDropzoneProps {
  value: ListingPhotoItem[];
  onChange: (photos: ListingPhotoItem[]) => void;
  minPhotos?: number;
  maxPhotos?: number;
  disabled?: boolean;
  error?: string;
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
}: PhotoDropzoneProps) {
  const { lang, t } = useI18n();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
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

    for (const file of files) {
      if (!ACCEPTED_MIME_TYPES.has(file.type)) {
        setLocalError(t("listings.errInvalidType"));
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setLocalError(t("listings.errFileTooLarge"));
        return;
      }
    }

    setIsUploading(true);
    try {
      const response = await uploadListingMedia(files);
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
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          disabled={disabled || isUploading}
          onChange={(e) => void handleFiles(e.target.files)}
        />

        {isUploading ? (
          <>
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-foreground">
              {t("listings.uploading")}
            </p>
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
          <AlertDescription>{displayedError}</AlertDescription>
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

              <div className="flex items-center justify-between gap-1 border-t border-border p-1.5">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    disabled={disabled || index === 0}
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
                    disabled={disabled || index === value.length - 1}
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
                      disabled={disabled}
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
                    disabled={disabled}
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
