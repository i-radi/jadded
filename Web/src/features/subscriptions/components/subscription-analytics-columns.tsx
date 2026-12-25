import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { TranslateFn, WebLang, WebTranslationKey } from "@/lib/i18n";
import { isSafeMediaUrl, resolveApiMediaUrl } from "@/lib/utils/media-url";
import type { SubscriptionListingStats } from "@/features/subscriptions/types";
import {
  formatDate,
  isFeaturedNow,
} from "@/features/subscriptions/utils/subscription-utils";
import { formatNumber } from "@/lib/i18n/format";

const STATUS_LABEL_KEYS: Record<string, WebTranslationKey> = {
  Approved: "listings.statusApproved",
  PendingReview: "listings.statusPendingReview",
  NeedsRevision: "listings.statusNeedsRevision",
};

function CountCell({ value }: { value: number }) {
  return (
    <span dir="ltr" className="font-mono text-sm font-medium">
      {formatNumber(value, "en")}
    </span>
  );
}

export function getSubscriptionAnalyticsColumns(options: {
  t: TranslateFn;
  lang: WebLang;
}): ColumnDef<SubscriptionListingStats>[] {
  const { t, lang } = options;

  return [
    {
      accessorKey: "title",
      header: t("subscription.colListing"),
      enableColumnFilter: false,
      meta: { label: t("subscription.colListing") },
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex min-w-[200px] items-center gap-3 text-start">
            <div className="size-10 shrink-0 overflow-hidden rounded-md bg-muted">
              {isSafeMediaUrl(item.coverPhotoUrl) ? (
                /* eslint-disable-next-line @next/next/no-img-element -- Dynamic R2/proxy listing image */
                <img
                  src={resolveApiMediaUrl(item.coverPhotoUrl)}
                  alt=""
                  className="size-full object-cover"
                />
              ) : null}
            </div>
            <Link
              href={`/listings/${item.id}`}
              className="line-clamp-2 font-medium max-md:min-h-11 text-foreground underline-offset-4 hover:underline"
            >
              {item.title}
            </Link>
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      header: t("subscription.colStatus"),
      enableColumnFilter: false,
      meta: { label: t("subscription.colStatus") },
      cell: ({ row }) => {
        const key = STATUS_LABEL_KEYS[row.original.status];
        return (
          <Badge variant="outline">{key ? t(key) : row.original.status}</Badge>
        );
      },
    },
    {
      accessorKey: "viewCount",
      header: t("subscription.colViews"),
      enableColumnFilter: false,
      meta: { label: t("subscription.colViews") },
      cell: ({ row }) => <CountCell value={row.original.viewCount} />,
    },
    {
      accessorKey: "phoneClickCount",
      header: t("subscription.colPhoneClicks"),
      enableColumnFilter: false,
      meta: { label: t("subscription.colPhoneClicks") },
      cell: ({ row }) => <CountCell value={row.original.phoneClickCount} />,
    },
    {
      accessorKey: "whatsAppClickCount",
      header: t("subscription.colWhatsAppClicks"),
      enableColumnFilter: false,
      meta: { label: t("subscription.colWhatsAppClicks") },
      cell: ({ row }) => <CountCell value={row.original.whatsAppClickCount} />,
    },
    {
      accessorKey: "featuredUntil",
      header: t("subscription.colFeaturedUntil"),
      enableColumnFilter: false,
      meta: { label: t("subscription.colFeaturedUntil") },
      cell: ({ row }) =>
        isFeaturedNow(row.original) ? (
          <Badge className="gap-1">
            <Sparkles className="size-3" />
            <span>{formatDate(row.original.featuredUntil, lang)}</span>
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
  ];
}
