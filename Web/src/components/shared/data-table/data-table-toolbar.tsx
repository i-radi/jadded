"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Table } from "@tanstack/react-table";
import { RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/hooks/use-i18n";

interface DataTableToolbarProps<TData> {
  table: Table<TData>;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  enableGlobalSearch?: boolean;
  globalSearchPlaceholder?: string;
  enableColumnVisibility?: boolean;
  activeFilterCount: number;
  onResetFilters: () => void;
  debounceMs?: number;
  toolbarActions?: ReactNode;
}

export function DataTableToolbar<TData>({
  table,
  globalSearch,
  onGlobalSearchChange,
  enableGlobalSearch = true,
  globalSearchPlaceholder,
  enableColumnVisibility = true,
  activeFilterCount,
  onResetFilters,
  debounceMs = 350,
  toolbarActions,
}: DataTableToolbarProps<TData>) {
  const { t } = useI18n();
  const [prevSearch, setPrevSearch] = useState(globalSearch);
  const [localSearch, setLocalSearch] = useState(globalSearch);
  const [columnsOpen, setColumnsOpen] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  if (globalSearch !== prevSearch) {
    setPrevSearch(globalSearch);
    setLocalSearch(globalSearch);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!columnsOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setColumnsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setColumnsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [columnsOpen]);

  const handleSearchInput = (value: string) => {
    setLocalSearch(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      onGlobalSearchChange(value.trim());
    }, debounceMs);
  };

  const handleClearSearch = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setLocalSearch("");
    onGlobalSearchChange("");
  };

  const hideableColumns = table
    .getAllColumns()
    .filter((column) => column.getCanHide());

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        {enableGlobalSearch ? (
          <div className="relative w-full sm:max-w-xs">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={localSearch}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder={
                globalSearchPlaceholder ?? t("table.searchPlaceholder")
              }
              aria-label={t("table.searchLabel")}
              className="h-9 ps-9 pe-8"
            />
            {localSearch ? (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label={t("table.clearSearch")}
                className="absolute end-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        ) : null}

        {activeFilterCount > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (timerRef.current) clearTimeout(timerRef.current);
              setLocalSearch("");
              onResetFilters();
            }}
            className="h-9 px-2.5"
          >
            <RotateCcw className="size-3.5" />
            <span>{t("table.resetFilters")}</span>
            <Badge variant="secondary" className="ms-1 px-1.5 py-0 text-[10px]">
              {activeFilterCount}
            </Badge>
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {toolbarActions}

        {enableColumnVisibility && hideableColumns.length > 0 ? (
          <div className="relative" ref={popoverRef}>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setColumnsOpen((prev) => !prev)}
              aria-expanded={columnsOpen}
              aria-haspopup="menu"
            >
              <SlidersHorizontal className="size-4" />
              <span>{t("table.columns")}</span>
            </Button>

            {columnsOpen ? (
              <div
                role="menu"
                className="absolute end-0 z-30 mt-2 w-52 rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-md"
              >
                <p className="px-2 py-1 text-start text-xs font-semibold text-muted-foreground">
                  {t("table.toggleColumns")}
                </p>
                <div className="mt-1 space-y-1">
                  {hideableColumns.map((column) => {
                    const label =
                      column.columnDef.meta?.label ??
                      (typeof column.columnDef.header === "string"
                        ? column.columnDef.header
                        : column.id);

                    return (
                      <label
                        key={column.id}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent max-md:min-h-11"
                      >
                        <Checkbox
                          checked={column.getIsVisible()}
                          onCheckedChange={(checked) =>
                            column.toggleVisibility(checked)
                          }
                        />
                        <span className="truncate">{label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
