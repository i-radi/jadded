import type { PaginatedResponse } from "@/types/common";

export type SortDirection = "asc" | "desc";

export type FilterOperator =
  | "contains"
  | "eq"
  | "in"
  | "gte"
  | "lte"
  | "between";

export interface ColumnFilterRule {
  field: string;
  operator: FilterOperator;
  value: string;
  valueTo?: string;
}

export interface DataTableQueryParams {
  page: number;
  pageSize: number;
  search?: string;
  sortBy?: string;
  sortDir?: SortDirection;
  filters: ColumnFilterRule[];
}

export const DEFAULT_TABLE_QUERY_PARAMS: DataTableQueryParams = {
  page: 1,
  pageSize: 10,
  filters: [],
};

/**
 * Serializes DataTableQueryParams into flat query parameters compatible with
 * ASP.NET Core [FromQuery] model binding:
 *   ?page=1&pageSize=10&sortBy=price&sortDir=desc
 *   &filters[0].field=category&filters[0].operator=eq&filters[0].value=Audio
 */
export function serializeTableQueryParams(
  params: DataTableQueryParams
): Record<string, string | number | undefined> {
  const query: Record<string, string | number | undefined> = {
    page: params.page,
    pageSize: params.pageSize,
    search: params.search?.trim() || undefined,
    sortBy: params.sortBy || undefined,
    sortDir: params.sortBy ? params.sortDir : undefined,
  };

  params.filters.forEach((filter, index) => {
    query[`filters[${index}].field`] = filter.field;
    query[`filters[${index}].operator`] = filter.operator;
    query[`filters[${index}].value`] = filter.value;
    if (filter.valueTo !== undefined && filter.valueTo !== "") {
      query[`filters[${index}].valueTo`] = filter.valueTo;
    }
  });

  return query;
}

/**
 * Builds a clean JSON body for POST-based ASP.NET Core search endpoints.
 */
export function toTableRequestBody(
  params: DataTableQueryParams
): DataTableQueryParams {
  return {
    page: params.page,
    pageSize: params.pageSize,
    search: params.search?.trim() || undefined,
    sortBy: params.sortBy || undefined,
    sortDir: params.sortBy ? params.sortDir : undefined,
    filters: params.filters,
  };
}

export interface ColumnFilterMetaInfo {
  filterVariant?: string;
  filterField?: string;
}

/**
 * Converts TanStack Table ColumnFiltersState into standard ColumnFilterRule[]
 * for backend API requests.
 */
export function buildColumnFilterRules(
  columnFilters: { id: string; value: unknown }[],
  columnMetaMap: Record<string, ColumnFilterMetaInfo>
): ColumnFilterRule[] {
  const rules: ColumnFilterRule[] = [];

  for (const filter of columnFilters) {
    const meta = columnMetaMap[filter.id];
    const field = meta?.filterField ?? filter.id;
    const variant = meta?.filterVariant ?? "text";

    if (variant === "numberRange" || variant === "dateRange") {
      if (!Array.isArray(filter.value)) continue;
      const rawMin = filter.value[0];
      const rawMax = filter.value[1];
      const min =
        rawMin !== undefined && rawMin !== null ? String(rawMin).trim() : "";
      const max =
        rawMax !== undefined && rawMax !== null ? String(rawMax).trim() : "";

      if (min !== "" && max !== "") {
        rules.push({ field, operator: "between", value: min, valueTo: max });
      } else if (min !== "") {
        rules.push({ field, operator: "gte", value: min });
      } else if (max !== "") {
        rules.push({ field, operator: "lte", value: max });
      }
      continue;
    }

    if (variant === "select" || variant === "boolean") {
      if (Array.isArray(filter.value)) {
        const cleaned = filter.value
          .map((item) => String(item).trim())
          .filter(Boolean);
        if (cleaned.length > 0) {
          rules.push({ field, operator: "in", value: cleaned.join(",") });
        }
        continue;
      }

      const valueStr =
        filter.value !== undefined && filter.value !== null
          ? String(filter.value).trim()
          : "";
      if (valueStr !== "") {
        rules.push({ field, operator: "eq", value: valueStr });
      }
      continue;
    }

    // Default text filter
    const textValue =
      filter.value !== undefined && filter.value !== null
        ? String(filter.value).trim()
        : "";
    if (textValue !== "") {
      rules.push({ field, operator: "contains", value: textValue });
    }
  }

  return rules;
}

function getNestedValue(record: object, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, segment) => {
    if (acc && typeof acc === "object" && segment in acc) {
      return (acc as Record<string, unknown>)[segment];
    }
    return undefined;
  }, record);
}

function compareComparable(rawValue: unknown, target: string): number | null {
  if (typeof rawValue === "number") {
    const targetNum = Number(target);
    if (Number.isNaN(targetNum)) return null;
    return rawValue - targetNum;
  }

  const rawStr = String(rawValue ?? "").trim();
  const rawNum = Number(rawStr);
  const targetNum = Number(target);
  if (rawStr !== "" && !Number.isNaN(rawNum) && !Number.isNaN(targetNum)) {
    return rawNum - targetNum;
  }

  const rawTime = Date.parse(rawStr);
  const targetTime = Date.parse(target);
  if (!Number.isNaN(rawTime) && !Number.isNaN(targetTime)) {
    return rawTime - targetTime;
  }

  return rawStr.localeCompare(target);
}

function matchesFilterRule(record: object, rule: ColumnFilterRule): boolean {
  const rawValue = getNestedValue(record, rule.field);
  if (rawValue === undefined || rawValue === null) return false;

  const normalizedRaw = String(rawValue).toLowerCase();
  const normalizedTarget = rule.value.toLowerCase();

  switch (rule.operator) {
    case "contains":
      return normalizedRaw.includes(normalizedTarget);
    case "eq":
      return normalizedRaw === normalizedTarget;
    case "in": {
      const options = rule.value
        .split(",")
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);
      return options.includes(normalizedRaw);
    }
    case "gte": {
      const cmp = compareComparable(rawValue, rule.value);
      return cmp !== null && cmp >= 0;
    }
    case "lte": {
      const cmp = compareComparable(rawValue, rule.value);
      return cmp !== null && cmp <= 0;
    }
    case "between": {
      const cmpMin = compareComparable(rawValue, rule.value);
      const cmpMax =
        rule.valueTo !== undefined
          ? compareComparable(rawValue, rule.valueTo)
          : 0;
      return cmpMin !== null && cmpMax !== null && cmpMin >= 0 && cmpMax <= 0;
    }
    default:
      return true;
  }
}

/**
 * Executes filtering, sorting, and pagination locally using the exact same
 * DataTableQueryParams wire contract used by ASP.NET Core backends (ideal for
 * demo mode and unit tests).
 */
export function applyClientSideQuery<T extends object>(
  items: readonly T[],
  params: DataTableQueryParams,
  searchFields?: (keyof T)[]
): PaginatedResponse<T> {
  const search = params.search?.trim().toLowerCase() ?? "";

  let filtered = items.filter((item) => {
    if (search) {
      const fieldsToSearch =
        searchFields && searchFields.length > 0
          ? searchFields.map((key) => String(key))
          : Object.keys(item);

      const matchesSearch = fieldsToSearch.some((field) => {
        const value = (item as Record<string, unknown>)[field];
        if (value === undefined || value === null) return false;
        return String(value).toLowerCase().includes(search);
      });

      if (!matchesSearch) return false;
    }

    for (const rule of params.filters) {
      if (!matchesFilterRule(item, rule)) {
        return false;
      }
    }

    return true;
  });

  if (params.sortBy) {
    const sortBy = params.sortBy;
    const directionMultiplier = params.sortDir === "desc" ? -1 : 1;

    filtered = [...filtered].sort((a, b) => {
      const aVal = getNestedValue(a, sortBy);
      const bVal = getNestedValue(b, sortBy);

      if (aVal === bVal) return 0;
      if (aVal === undefined || aVal === null) return 1;
      if (bVal === undefined || bVal === null) return -1;

      if (typeof aVal === "number" && typeof bVal === "number") {
        return (aVal - bVal) * directionMultiplier;
      }
      if (typeof aVal === "boolean" && typeof bVal === "boolean") {
        return (Number(aVal) - Number(bVal)) * directionMultiplier;
      }

      return String(aVal).localeCompare(String(bVal)) * directionMultiplier;
    });
  }

  const safePageSize = Math.max(1, params.pageSize);
  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const safePage = Math.min(Math.max(1, params.page), totalPages);
  const startIndex = (safePage - 1) * safePageSize;

  return {
    items: filtered.slice(startIndex, startIndex + safePageSize),
    page: safePage,
    pageSize: safePageSize,
    totalCount,
    totalPages,
  };
}
