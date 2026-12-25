import type { ReactNode } from "react";
import type { ColumnDef, RowData } from "@tanstack/react-table";
import type { DataTableQueryParams } from "@/lib/table/table-contract";

export type DataTableFilterVariant =
  | "text"
  | "select"
  | "numberRange"
  | "dateRange"
  | "boolean";

export interface DataTableFilterOption {
  label: string;
  value: string;
}

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Per-column filter UI rendered in the column filter row */
    filterVariant?: DataTableFilterVariant;
    filterPlaceholder?: string;
    filterOptions?: DataTableFilterOption[];
    /** Override the backend query field name when different from column id */
    filterField?: string;
    /** Human-readable column label used in Column Visibility menu */
    label?: string;
    /** Logical horizontal alignment (RTL-safe) */
    align?: "start" | "center" | "end";
  }
}

export type DataTableColumnMeta = {
  filterVariant?: DataTableFilterVariant;
  filterPlaceholder?: string;
  filterOptions?: DataTableFilterOption[];
  filterField?: string;
  label?: string;
  align?: "start" | "center" | "end";
};

export interface DataTableProps<TData, TValue> {
  mode?: "client" | "server";
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  /** Total record count from backend (required for server mode pagination) */
  totalCount?: number;
  /** Controlled query state (used in server mode, e.g. from useUrlDataTableState) */
  queryState?: DataTableQueryParams;
  onQueryChange?: (next: DataTableQueryParams) => void;
  isLoading?: boolean;
  isFetching?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  enableColumnFilters?: boolean;
  enableGlobalSearch?: boolean;
  globalSearchPlaceholder?: string;
  enableColumnVisibility?: boolean;
  enableRowSelection?: boolean;
  onRowSelectionChange?: (rows: TData[]) => void;
  pageSizeOptions?: number[];
  defaultPageSize?: number;
  debounceMs?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Active filters kept outside the table (e.g. a status select), counted by "Reset filters". */
  extraActiveFilterCount?: number;
  /** Clears those filters when "Reset filters" is pressed. */
  onResetExtraFilters?: () => void;
  toolbarActions?: ReactNode;
  getRowId?: (originalRow: TData, index: number) => string;
}
