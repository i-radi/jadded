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
            {selectedCount} selected ·
          </span>
        ) : null}
        Showing{" "}
        <span className="font-medium text-foreground tabular-nums">
          {startRow}–{endRow}
        </span>{" "}
        of{" "}
        <span className="font-medium text-foreground tabular-nums">
          {totalCount}
        </span>{" "}
        results
      </div>

      <div className="flex flex-wrap items-center gap-4 sm:gap-6">
        <div className="flex items-center gap-2">
          <span className="text-xs whitespace-nowrap text-muted-foreground">
            Rows per page
          </span>
          <div className="w-20">
            <Select
              aria-label="Rows per page"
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
          Page {currentPage} of {pageCount}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
            aria-label="Go to first page"
          >
            <ChevronsLeft className="size-4 rtl:rotate-180" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            aria-label="Go to previous page"
          >
            <ChevronLeft className="size-4 rtl:rotate-180" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            aria-label="Go to next page"
          >
            <ChevronRight className="size-4 rtl:rotate-180" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.setPageIndex(pageCount - 1)}
            disabled={!table.getCanNextPage()}
            aria-label="Go to last page"
          >
            <ChevronsRight className="size-4 rtl:rotate-180" />
          </Button>
        </div>
      </div>
    </div>
  );
}
