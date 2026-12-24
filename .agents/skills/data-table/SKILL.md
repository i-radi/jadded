---
name: data-table
description: >-
  Use this skill whenever building or modifying any tabular view, admin list,
  report, or filtered grid in Web/. Enforces the generic DataTable<TData>
  shared component, per-column filter definitions, URL state via nuqs,
  TanStack Query keepPreviousData, and the standard ASP.NET Core query contract.
---

# Generic Data Table Guide (`<DataTable<TData, TValue> />`)

Never build ad-hoc `<table>` markup for entity lists. Always use the shared generic **`DataTable`** from `@/components/shared/data-table` and the standard query wire contract from `@/lib/table/table-contract`.

---

## 1. Column Definitions & Per-Column Filters

Define columns in `src/features/<feature>/components/<entity>-columns.tsx` using `ColumnDef<TData>` and configure per-column filters via `meta`:

| `meta.filterVariant` | UI Rendered in Column Filter Row | Emitted `ColumnFilterRule` Operator |
| :--- | :--- | :--- |
| `"text"` | Debounced text input + clear button | `contains` |
| `"select"` | Dropdown (`All` + `meta.filterOptions`) | `eq` |
| `"boolean"` | Dropdown (`All` / `Yes` / `No`) | `eq` (`"true"` / `"false"`) |
| `"numberRange"` | Min / Max numeric inputs (debounced) | `gte`, `lte`, or `between` |
| `"dateRange"` | From / To date inputs | `gte`, `lte`, or `between` |

```tsx
import type { ColumnDef } from "@tanstack/react-table";

export const orderColumns: ColumnDef<Order>[] = [
  {
    accessorKey: "orderNumber",
    header: "Order #",
    meta: { label: "Order #", filterVariant: "text", filterPlaceholder: "Search #..." },
  },
  {
    accessorKey: "status",
    header: "Status",
    meta: {
      label: "Status",
      filterVariant: "select",
      filterOptions: [
        { label: "Pending", value: "Pending" },
        { label: "Paid", value: "Paid" },
      ],
    },
  },
  {
    accessorKey: "total",
    header: "Total",
    meta: { label: "Total", filterVariant: "numberRange", align: "end" },
  },
  {
    accessorKey: "isExpress",
    header: "Express",
    meta: { label: "Express", filterVariant: "boolean" },
  },
];
```

---

## 2. Server Mode (Default for `.NET` APIs) vs. Client Mode

- **Use `mode="server"`** for any endpoint backed by ASP.NET Core pagination/filtering:
  1. Manage state with `useUrlDataTableState({ pageSize: 10 })` (syncs `page`, `pageSize`, `search`, `sortBy`, `sortDir`, `filters` to the URL via `nuqs`).
  2. Wrap the component rendering `useUrlDataTableState` inside a **`<Suspense>` boundary** on its `page.tsx` (required by Next.js 16 `cacheComponents: true`).
  3. Fetch data in `hooks/use-<entities>.ts` with `placeholderData: keepPreviousData` from `@tanstack/react-query` so page transitions never flash empty skeletons.
  4. In `api/<feature>-api.ts`, pass `query: serializeTableQueryParams(params)` to `apiClient.get<PaginatedResponse<T>>(...)`.
- **Use `mode="client"`** only for small in-memory datasets (< 200 rows) where all items are already loaded.

---

## 3. Standard ASP.NET Core (.NET) Backend Contract

`serializeTableQueryParams(params)` emits query strings that bind directly to ASP.NET Core `[FromQuery]` DTOs without custom model binders:

```text
GET /api/admin/categories/paged?page=1&pageSize=10&search=sofa&sortBy=minAllowedPriceEgp&sortDir=desc
  &filters[0].field=isActive&filters[0].operator=eq&filters[0].value=true
  &filters[1].field=minAllowedPriceEgp&filters[1].operator=between&filters[1].value=50&filters[1].valueTo=300
```

Drop these matching C# DTOs into your `.NET` Application/API layer:

```csharp
public sealed class PagedQueryRequest
{
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 10;
    public string? Search { get; init; }
    public string? SortBy { get; init; }
    public string? SortDir { get; init; } // "asc" | "desc"
    public List<ColumnFilterRuleDto> Filters { get; init; } = [];
}

public sealed class ColumnFilterRuleDto
{
    public string Field { get; init; } = string.Empty;
    public string Operator { get; init; } = "contains"; // contains | eq | in | gte | lte | between
    public string Value { get; init; } = string.Empty;
    public string? ValueTo { get; init; }
}

public sealed record PagedResult<T>(
    IReadOnlyList<T> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages
);
```

In your `.NET` Controller:

```csharp
[HttpGet("paged")]
public async Task<ActionResult<PagedResult<AdminCategorySummaryDto>>> GetPaged(
    [FromQuery] PagedQueryRequest request,
    CancellationToken ct)
{
    var result = await _sender.Send(new ListAdminCategoriesPagedRequest(request), ct);
    return Ok(result);
}
```
