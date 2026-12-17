"use client";

import { useCallback, useMemo, useState } from "react";
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  parseAsStringEnum,
  useQueryStates,
} from "nuqs";
import { z } from "zod";
import {
  DEFAULT_TABLE_QUERY_PARAMS,
  type ColumnFilterRule,
  type DataTableQueryParams,
  type SortDirection,
} from "@/lib/table/table-contract";

const columnFilterRuleSchema = z.object({
  field: z.string(),
  operator: z.enum(["contains", "eq", "in", "gte", "lte", "between"]),
  value: z.string(),
  valueTo: z.string().optional(),
});

const filtersArraySchema = z.array(columnFilterRuleSchema);

export interface UseDataTableStateReturn {
  queryState: DataTableQueryParams;
  setQueryState: (
    next:
      | DataTableQueryParams
      | ((prev: DataTableQueryParams) => DataTableQueryParams)
  ) => void;
  resetQueryState: () => void;
}

/**
 * Local React state hook for DataTable query parameters (non-URL).
 */
export function useDataTableState(
  initial?: Partial<DataTableQueryParams>
): UseDataTableStateReturn {
  const initialState = useMemo<DataTableQueryParams>(
    () => ({
      ...DEFAULT_TABLE_QUERY_PARAMS,
      ...initial,
      filters: initial?.filters ?? [],
    }),
    [initial]
  );

  const [queryState, setQueryState] = useState<DataTableQueryParams>(initialState);

  const resetQueryState = useCallback(() => {
    setQueryState(initialState);
  }, [initialState]);

  return { queryState, setQueryState, resetQueryState };
}

/**
 * URL-synchronized DataTable state hook powered by `nuqs`.
 * Keeps page, pageSize, search, sorting, and per-column filters shareable and
 * bookmarkable across reloads and Back/Forward navigation.
 *
 * NOTE: Components calling this hook MUST be rendered inside a <Suspense> boundary
 * in Next.js App Router.
 */
export function useUrlDataTableState(
  initial?: Partial<DataTableQueryParams>
): UseDataTableStateReturn {
  const defaults = useMemo<DataTableQueryParams>(
    () => ({
      ...DEFAULT_TABLE_QUERY_PARAMS,
      ...initial,
      filters: initial?.filters ?? [],
    }),
    [initial]
  );

  const [urlState, setUrlState] = useQueryStates(
    {
      page: parseAsInteger.withDefault(defaults.page),
      pageSize: parseAsInteger.withDefault(defaults.pageSize),
      search: parseAsString.withDefault(defaults.search ?? ""),
      sortBy: parseAsString.withDefault(defaults.sortBy ?? ""),
      sortDir: parseAsStringEnum<SortDirection>(["asc", "desc"]).withDefault(
        defaults.sortDir ?? "asc"
      ),
      filters: parseAsJson<ColumnFilterRule[]>((raw) => {
        const parsed = filtersArraySchema.safeParse(raw);
        return parsed.success ? parsed.data : null;
      }).withDefault(defaults.filters),
    },
    { history: "replace" }
  );

  const queryState = useMemo<DataTableQueryParams>(
    () => ({
      page: Math.max(1, urlState.page),
      pageSize: Math.max(1, urlState.pageSize),
      search: urlState.search || undefined,
      sortBy: urlState.sortBy || undefined,
      sortDir: urlState.sortBy ? urlState.sortDir : undefined,
      filters: urlState.filters,
    }),
    [urlState]
  );

  const setQueryState = useCallback(
    (
      next:
        | DataTableQueryParams
        | ((prev: DataTableQueryParams) => DataTableQueryParams)
    ) => {
      const resolved = typeof next === "function" ? next(queryState) : next;
      void setUrlState({
        page: resolved.page <= 1 ? null : resolved.page,
        pageSize:
          resolved.pageSize === defaults.pageSize ? null : resolved.pageSize,
        search: resolved.search?.trim() ? resolved.search.trim() : null,
        sortBy: resolved.sortBy ? resolved.sortBy : null,
        sortDir: resolved.sortBy ? (resolved.sortDir ?? "asc") : null,
        filters: resolved.filters.length > 0 ? resolved.filters : null,
      });
    },
    [defaults.pageSize, queryState, setUrlState]
  );

  const resetQueryState = useCallback(() => {
    void setUrlState({
      page: null,
      pageSize: null,
      search: null,
      sortBy: null,
      sortDir: null,
      filters: null,
    });
  }, [setUrlState]);

  return { queryState, setQueryState, resetQueryState };
}
