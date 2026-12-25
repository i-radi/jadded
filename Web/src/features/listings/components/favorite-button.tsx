"use client";

import type { MouseEvent } from "react";
import { Heart } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useI18n } from "@/hooks/use-i18n";
import {
  redirectToLogin,
  useToggleFavorite,
} from "@/features/listings/hooks/use-discovery";

interface FavoriteButtonProps {
  listingId: string;
  isFavorite: boolean;
  isAuthenticated: boolean;
  /** `overlay` = round icon on a photo; `inline` = outlined button with a label. */
  variant?: "overlay" | "inline";
  className?: string;
}

export function FavoriteButton({
  listingId,
  isFavorite,
  isAuthenticated,
  variant = "overlay",
  className,
}: FavoriteButtonProps) {
  const { t } = useI18n();
  const toggleMutation = useToggleFavorite();
  const label = isFavorite ? t("favorites.remove") : t("favorites.add");

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isAuthenticated) {
      redirectToLogin();
      return;
    }
    toggleMutation.mutate({ listingId, isFavorite: !isFavorite });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={toggleMutation.isPending}
      aria-pressed={isFavorite}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
        variant === "overlay"
          ? "size-9 max-md:size-11 rounded-full border border-border bg-background/90 text-foreground shadow-xs backdrop-blur-xs hover:bg-background"
          : "h-10 max-md:min-h-11 rounded-md border border-input bg-background px-4 text-sm font-medium hover:bg-accent hover:text-accent-foreground",
        className
      )}
    >
      <Heart
        className={cn(
          "size-4 shrink-0",
          isFavorite ? "fill-destructive text-destructive" : ""
        )}
      />
      {variant === "inline" ? <span>{label}</span> : null}
    </button>
  );
}
