"use client";

import type { Table } from "@tanstack/react-table";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useI18n } from "@/hooks/use-i18n";

interface DataTablePaginationProps<TData> {
  table: Table<TData>;
  totalCount: number;
  pageSizeOptions: number[];
  enableRowSelection?: boolean;
}

export function DataTablePagination<TData>({
  table,
  totalCount,
  pageSizeOptions,
  enableRowSelection = false,
}: DataTablePaginationProps<TData>) {
  const { t } = useI18n();
  const { pageIndex, pageSize } = table.getState().pagination;
  const pageCount = Math.max(1, table.getPageCount());
  const currentPage = pageIndex + 1;

  const startRow = totalCount === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min((pageIndex + 1) * pageSize, totalCount);
  const selectedCount = enableRowSelection
    ? table.getFilteredSelectedRowModel().rows.length
    : 0;

  return (
    <div className="flex flex-col items-center justify-between gap-4 px-1 pt-2 text-sm sm:flex-row">
      <div className="text-start text-xs text-muted-foreground">
        {enableRowSelection && selectedCount > 0 ? (
          <span className="me-2 font-medium text-foreground">
            {t("table.selected").replace("{count}", String(selectedCount))} ·
          </span>
        ) : null}
        <span className="tabular-nums">
          {t("table.showing")
            .replace("{from}", String(startRow))
            .replace("{to}", String(endRow))
            .replace("{total}", String(totalCount))}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-4 sm:gap-6">
        <div className="flex items-center gap-2">
          <span className="text-xs whitespace-nowrap text-muted-foreground">
            {t("table.rowsPerPage")}
          </span>
          <div className="w-20">
            <Select
              aria-label={t("table.rowsPerPage")}
              value={String(pageSize)}
              onChange={(e) => {
                table.setPageSize(Number(e.target.value));
              }}
              className="h-8 text-xs"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={String(size)}>
                  {size}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="text-xs font-medium whitespace-nowrap tabular-nums">
          {t("table.pageOf")
            .replace("{page}", String(currentPage))
            .replace("{count}", String(pageCount))}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
            aria-label={t("table.firstPage")}
          >
            <ChevronsLeft className="size-4 rtl:rotate-180" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            aria-label={t("table.prevPage")}
          >
            <ChevronLeft className="size-4 rtl:rotate-180" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            aria-label={t("table.nextPage")}
          >
            <ChevronRight className="size-4 rtl:rotate-180" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.setPageIndex(pageCount - 1)}
            disabled={!table.getCanNextPage()}
            aria-label={t("table.lastPage")}
          >
            <ChevronsRight className="size-4 rtl:rotate-180" />
          </Button>
        </div>
      </div>
    </div>
  );
}
