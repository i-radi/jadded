"use client";

import { useState } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";
import { getNameInitials } from "@/lib/utils/initials";
import { isSafeMediaUrl, resolveApiMediaUrl } from "@/lib/utils/media-url";

const avatarVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary",
  {
    variants: {
      size: {
        sm: "size-6 text-[10px]",
        md: "size-11 text-sm",
        lg: "size-20 text-2xl",
      },
    },
    defaultVariants: { size: "md" },
  }
);

interface UserAvatarProps extends VariantProps<typeof avatarVariants> {
  /** Display name: source of the initials and of the accessible label. */
  name: string;
  /** Absolute URL or API-relative path; initials are shown when missing. */
  avatarUrl?: string | null;
  className?: string;
}

/** Round user photo, falling back to the name's initials. */
export function UserAvatar({ name, avatarUrl, size, className }: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = isSafeMediaUrl(avatarUrl)
    ? resolveApiMediaUrl(avatarUrl.trim())
    : null;
  const showImage = src !== null && src !== failedSrc;

  return (
    <span
      role="img"
      aria-label={name}
      className={cn(avatarVariants({ size }), className)}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- Dynamic R2/proxy avatar image
        <img
          src={src}
          alt=""
          loading="lazy"
          className="size-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span aria-hidden="true">{getNameInitials(name)}</span>
      )}
    </span>
  );
}
