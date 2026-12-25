"use client";

import { useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type FilterFn,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  buildColumnFilterRules,
  DEFAULT_TABLE_QUERY_PARAMS,
  type ColumnFilterMetaInfo,
  type ColumnFilterRule,
} from "@/lib/table/table-contract";
import { cn } from "@/lib/utils/cn";
import { ColumnFilter } from "@/components/shared/data-table/column-filter";
import { DataTablePagination } from "@/components/shared/data-table/data-table-pagination";
import { DataTableToolbar } from "@/components/shared/data-table/data-table-toolbar";
import type { DataTableProps } from "@/components/shared/data-table/types";
import { useI18n } from "@/hooks/use-i18n";

function getColumnId<TData, TValue>(
  column: ColumnDef<TData, TValue>,
  index: number
): string {
  if (column.id) return column.id;
  if ("accessorKey" in column && typeof column.accessorKey === "string") {
    return column.accessorKey;
  }
  return `col_${index}`;
}

const numberRangeFilterFn: FilterFn<unknown> = (row, columnId, filterValue) => {
  if (!Array.isArray(filterValue)) return true;
  const rawMin = filterValue[0];
  const rawMax = filterValue[1];
  const minStr =
    rawMin !== undefined && rawMin !== null ? String(rawMin).trim() : "";
  const maxStr =
    rawMax !== undefined && rawMax !== null ? String(rawMax).trim() : "";

  if (!minStr && !maxStr) return true;

  const cellValue = Number(row.getValue(columnId));
  if (Number.isNaN(cellValue)) return false;

  if (minStr && cellValue < Number(minStr)) return false;
  if (maxStr && cellValue > Number(maxStr)) return false;
  return true;
};

const dateRangeFilterFn: FilterFn<unknown> = (row, columnId, filterValue) => {
  if (!Array.isArray(filterValue)) return true;
  const rawFrom = filterValue[0];
  const rawTo = filterValue[1];
  const fromStr =
    rawFrom !== undefined && rawFrom !== null ? String(rawFrom).trim() : "";
  const toStr =
    rawTo !== undefined && rawTo !== null ? String(rawTo).trim() : "";

  if (!fromStr && !toStr) return true;

  const cellTime = Date.parse(String(row.getValue(columnId) ?? ""));
  if (Number.isNaN(cellTime)) return false;

  if (fromStr) {
    const fromTime = Date.parse(fromStr);
    if (!Number.isNaN(fromTime) && cellTime < fromTime) return false;
  }
  if (toStr) {
    const toTime = Date.parse(toStr);
    if (!Number.isNaN(toTime) && cellTime > toTime) return false;
  }
  return true;
};

const booleanFilterFn: FilterFn<unknown> = (row, columnId, filterValue) => {
  if (filterValue === undefined || filterValue === null || filterValue === "") {
    return true;
  }
  return (
    String(row.getValue(columnId)).toLowerCase() ===
    String(filterValue).toLowerCase()
  );
};

const selectFilterFn: FilterFn<unknown> = (row, columnId, filterValue) => {
  if (filterValue === undefined || filterValue === null || filterValue === "") {
    return true;
  }
  return (
    String(row.getValue(columnId)).toLowerCase() ===
    String(filterValue).toLowerCase()
  );
};

function rulesToColumnFilters(
  rules: ColumnFilterRule[],
  fieldToColumnIdMap: Record<string, string>,
  columnMetaMap: Record<string, ColumnFilterMetaInfo>
): ColumnFiltersState {
  return rules.map((rule) => {
    const columnId = fieldToColumnIdMap[rule.field] ?? rule.field;
    const variant = columnMetaMap[columnId]?.filterVariant;

    if (variant === "numberRange" || variant === "dateRange") {
      if (rule.operator === "between") {
        return { id: columnId, value: [rule.value, rule.valueTo ?? ""] };
      }
      if (rule.operator === "gte") {
        return { id: columnId, value: [rule.value, ""] };
      }
      if (rule.operator === "lte") {
        return { id: columnId, value: ["", rule.value] };
      }
    }

    return { id: columnId, value: rule.value };
  });
}

export function DataTable<TData, TValue>({
  mode = "client",
  columns,
  data,
  totalCount,
  queryState,
  onQueryChange,
  isLoading = false,
  isFetching = false,
  isError = false,
  errorMessage,
  onRetry,
  enableColumnFilters = true,
  enableGlobalSearch = true,
  globalSearchPlaceholder,
  enableColumnVisibility = true,
  enableRowSelection = false,
  onRowSelectionChange,
  pageSizeOptions = [10, 20, 50, 100],
  defaultPageSize = 10,
  debounceMs = 350,
  emptyTitle,
  emptyDescription,
  toolbarActions,
  extraActiveFilterCount = 0,
  onResetExtraFilters,
  getRowId,
}: DataTableProps<TData, TValue>) {
  const { t } = useI18n();
  const isServer = mode === "server";
  const serverQuery = queryState ?? {
    ...DEFAULT_TABLE_QUERY_PARAMS,
    pageSize: defaultPageSize,
  };

  // Client-mode local states
  const [clientSorting, setClientSorting] = useState<SortingState>([]);
  const [clientColumnFilters, setClientColumnFilters] =
    useState<ColumnFiltersState>([]);
  const [clientGlobalFilter, setClientGlobalFilter] = useState("");
  const [clientPagination, setClientPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: defaultPageSize,
  });

  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const { columnMetaMap, fieldToColumnIdMap, preparedColumns } = useMemo(() => {
    const metaMap: Record<string, ColumnFilterMetaInfo> = {};
    const fieldMap: Record<string, string> = {};

    const mappedCols: ColumnDef<TData, TValue>[] = columns.map((col, idx) => {
      const id = getColumnId(col, idx);
      const meta = col.meta;
      metaMap[id] = {
        filterVariant: meta?.filterVariant,
        filterField: meta?.filterField,
      };
      fieldMap[meta?.filterField ?? id] = id;

      if (col.filterFn || !meta?.filterVariant) {
        return col;
      }

      if (meta.filterVariant === "numberRange") {
        return { ...col, filterFn: numberRangeFilterFn as FilterFn<TData> };
      }
      if (meta.filterVariant === "dateRange") {
        return { ...col, filterFn: dateRangeFilterFn as FilterFn<TData> };
      }
      if (meta.filterVariant === "boolean") {
        return { ...col, filterFn: booleanFilterFn as FilterFn<TData> };
      }
      if (meta.filterVariant === "select") {
        return { ...col, filterFn: selectFilterFn as FilterFn<TData> };
      }
      return col;
    });

    if (enableRowSelection) {
      const selectCol: ColumnDef<TData, TValue> = {
        id: "__select__",
        enableSorting: false,
        enableColumnFilter: false,
        enableHiding: false,
        header: ({ table }) => (
          <Checkbox
            aria-label={t("table.selectAll")}
            checked={table.getIsAllPageRowsSelected()}
            indeterminate={
              table.getIsSomePageRowsSelected() &&
              !table.getIsAllPageRowsSelected()
            }
            onCheckedChange={(checked) =>
              table.toggleAllPageRowsSelected(checked)
            }
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={t("table.selectRow")}
            checked={row.getIsSelected()}
            disabled={!row.getCanSelect()}
            onCheckedChange={(checked) => row.toggleSelected(checked)}
          />
        ),
      };
      return {
        columnMetaMap: metaMap,
        fieldToColumnIdMap: fieldMap,
        preparedColumns: [selectCol, ...mappedCols],
      };
    }

    return {
      columnMetaMap: metaMap,
      fieldToColumnIdMap: fieldMap,
      preparedColumns: mappedCols,
    };
  }, [columns, enableRowSelection, t]);

  const activeSorting: SortingState = useMemo(() => {
    if (!isServer) return clientSorting;
    return serverQuery.sortBy
      ? [{ id: serverQuery.sortBy, desc: serverQuery.sortDir === "desc" }]
      : [];
  }, [clientSorting, isServer, serverQuery.sortBy, serverQuery.sortDir]);

  const activeColumnFilters: ColumnFiltersState = useMemo(() => {
    if (!isServer) return clientColumnFilters;
    return rulesToColumnFilters(
      serverQuery.filters,
      fieldToColumnIdMap,
      columnMetaMap
    );
  }, [
    clientColumnFilters,
    columnMetaMap,
    fieldToColumnIdMap,
    isServer,
    serverQuery.filters,
  ]);

  const activePagination: PaginationState = useMemo(() => {
    if (!isServer) return clientPagination;
    return {
      pageIndex: Math.max(0, serverQuery.page - 1),
      pageSize: serverQuery.pageSize,
    };
  }, [clientPagination, isServer, serverQuery.page, serverQuery.pageSize]);

  const activeGlobalSearch = isServer
    ? (serverQuery.search ?? "")
    : clientGlobalFilter;

  const resolvedTotalCount = isServer
    ? (totalCount ?? data.length)
    : data.length;

  const serverPageCount = isServer
    ? Math.max(1, Math.ceil(resolvedTotalCount / Math.max(1, serverQuery.pageSize)))
    : undefined;

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns: preparedColumns,
    getRowId,
    manualPagination: isServer,
    manualSorting: isServer,
    manualFiltering: isServer,
    pageCount: serverPageCount,
    state: {
      sorting: activeSorting,
      columnFilters: activeColumnFilters,
      globalFilter: isServer ? undefined : clientGlobalFilter,
      pagination: activePagination,
      columnVisibility,
      rowSelection,
    },
    onSortingChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(activeSorting) : updater;
      if (!isServer) {
        setClientSorting(next);
        setClientPagination((prev) => ({ ...prev, pageIndex: 0 }));
        return;
      }
      const primary = next[0];
      onQueryChange?.({
        ...serverQuery,
        page: 1,
        sortBy: primary?.id,
        sortDir: primary ? (primary.desc ? "desc" : "asc") : undefined,
      });
    },
    onColumnFiltersChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(activeColumnFilters) : updater;
      if (!isServer) {
        setClientColumnFilters(next);
        setClientPagination((prev) => ({ ...prev, pageIndex: 0 }));
        return;
      }
      const nextRules = buildColumnFilterRules(next, columnMetaMap);
      onQueryChange?.({
        ...serverQuery,
        page: 1,
        filters: nextRules,
      });
    },
    onGlobalFilterChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(clientGlobalFilter) : updater;
      if (!isServer) {
        setClientGlobalFilter(next);
        setClientPagination((prev) => ({ ...prev, pageIndex: 0 }));
      }
    },
    onPaginationChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(activePagination) : updater;
      if (!isServer) {
        setClientPagination(next);
        return;
      }
      const pageSizeChanged = next.pageSize !== serverQuery.pageSize;
      onQueryChange?.({
        ...serverQuery,
        page: pageSizeChanged ? 1 : next.pageIndex + 1,
        pageSize: next.pageSize,
      });
    },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(rowSelection) : updater;
      setRowSelection(next);
      if (onRowSelectionChange) {
        const selectedRows = table
          .getCoreRowModel()
          .rows.filter((row) => !!next[row.id])
          .map((row) => row.original);
        onRowSelectionChange(selectedRows);
      }
    },
    enableRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: isServer ? undefined : getFilteredRowModel(),
    getSortedRowModel: isServer ? undefined : getSortedRowModel(),
    getPaginationRowModel: isServer ? undefined : getPaginationRowModel(),
  });

  const handleGlobalSearchChange = (value: string) => {
    if (!isServer) {
      setClientGlobalFilter(value);
      setClientPagination((prev) => ({ ...prev, pageIndex: 0 }));
      return;
    }
    onQueryChange?.({
      ...serverQuery,
      page: 1,
      search: value || undefined,
    });
  };

  const handleResetFilters = () => {
    onResetExtraFilters?.();
    if (!isServer) {
      setClientColumnFilters([]);
      setClientGlobalFilter("");
      setClientPagination((prev) => ({ ...prev, pageIndex: 0 }));
      return;
    }
    onQueryChange?.({
      ...serverQuery,
      page: 1,
      search: undefined,
      filters: [],
    });
  };

  const activeFilterCount =
    activeColumnFilters.length +
    (activeGlobalSearch.trim() ? 1 : 0) +
    extraActiveFilterCount;

  const hasFilterableColumn =
    enableColumnFilters &&
    table
      .getAllLeafColumns()
      .some((col) => col.getCanFilter() && !!col.columnDef.meta?.filterVariant);

  const displayTotalCount = isServer
    ? resolvedTotalCount
    : table.getFilteredRowModel().rows.length;

  const visibleColCount = Math.max(1, table.getVisibleLeafColumns().length);
  const rows = table.getRowModel().rows;

  return (
    <div className="space-y-4">
      <DataTableToolbar
        table={table}
        globalSearch={activeGlobalSearch}
        onGlobalSearchChange={handleGlobalSearchChange}
        enableGlobalSearch={enableGlobalSearch}
        globalSearchPlaceholder={globalSearchPlaceholder}
        enableColumnVisibility={enableColumnVisibility}
        activeFilterCount={activeFilterCount}
        onResetFilters={handleResetFilters}
        debounceMs={debounceMs}
        toolbarActions={toolbarActions}
      />

      {isError ? (
        <ErrorState
          title={t("table.loadError")}
          description={
            errorMessage ?? t("table.loadErrorBody")
          }
          onRetry={onRetry}
        />
      ) : (
        <div className="relative overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {isFetching && !isLoading ? (
            <div
              aria-label={t("table.refreshing")}
              className="absolute inset-x-0 top-0 z-20 h-0.5 animate-pulse bg-primary"
            />
          ) : null}

          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent">
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sortDir = header.column.getIsSorted();
                    const align = header.column.columnDef.meta?.align ?? "start";

                    return (
                      <TableHead
                        key={header.id}
                        className={cn(
                          align === "center" && "text-center",
                          align === "end" && "text-end"
                        )}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1.5 font-medium text-foreground max-md:min-h-11 max-md:min-w-11 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span>
                              {flexRender(
                                header.column.columnDef.header,
                                header.getContext()
                              )}
                            </span>
                            {sortDir === "asc" ? (
                              <ArrowUp className="size-3.5 text-primary" />
                            ) : sortDir === "desc" ? (
                              <ArrowDown className="size-3.5 text-primary" />
                            ) : (
                              <ArrowUpDown className="size-3.5 text-muted-foreground/70" />
                            )}
                          </button>
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}

              {hasFilterableColumn ? (
                <TableRow className="bg-muted/20 hover:bg-muted/20">
                  {table.getVisibleLeafColumns().map((column) => (
                    <TableHead
                      key={`${column.id}-filter`}
                      className="h-auto py-2 align-top"
                    >
                      <ColumnFilter column={column} debounceMs={debounceMs} />
                    </TableHead>
                  ))}
                </TableRow>
              ) : null}
            </TableHeader>

            <TableBody>
              {isLoading ? (
                Array.from({ length: Math.min(activePagination.pageSize, 6) }).map(
                  (_, rowIndex) => (
                    <TableRow key={`skeleton-${rowIndex}`}>
                      {Array.from({ length: visibleColCount }).map(
                        (__, colIndex) => (
                          <TableCell key={`skeleton-${rowIndex}-${colIndex}`}>
                            <div className="h-4 w-full animate-pulse rounded bg-muted" />
                          </TableCell>
                        )
                      )}
                    </TableRow>
                  )
                )
              ) : rows.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={visibleColCount} className="p-6">
                    <EmptyState
                      title={emptyTitle ?? t("table.emptyTitle")}
                      description={emptyDescription ?? t("table.emptyBody")}
                      action={
                        activeFilterCount > 0 ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleResetFilters}
                          >
                            Reset filters
                          </Button>
                        ) : undefined
                      }
                    />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const align = cell.column.columnDef.meta?.align ?? "start";
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            align === "center" && "text-center",
                            align === "end" && "text-end"
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <DataTablePagination
        table={table}
        totalCount={displayTotalCount}
        pageSizeOptions={pageSizeOptions}
        enableRowSelection={enableRowSelection}
      />
    </div>
  );
}
