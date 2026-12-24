"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";

interface FeedPaginationProps {
  page: number;
  totalPages: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
}

export function FeedPagination({
  page,
  totalPages,
  disabled,
  onPageChange,
}: FeedPaginationProps) {
  const { t } = useI18n();
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label={t("discover.paginationLabel")}
      className="flex items-center justify-center gap-3 pt-2"
    >
      <Button
        size="sm"
        variant="outline"
        disabled={disabled || page <= 1}
        onClick={() => onPageChange(Math.max(1, page - 1))}
      >
        <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        {t("listings.prevPage")}
      </Button>
      <span className="text-xs text-muted-foreground" dir="ltr">
        {page} / {totalPages}
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={disabled || page >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
      >
        {t("listings.nextPage")}
        <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
      </Button>
    </nav>
  );
}
