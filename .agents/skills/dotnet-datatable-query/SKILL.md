---
name: dotnet-datatable-query
description: Implement server-side DataTable filtering, sorting, and offset pagination in Jadded API/ using DataTableFieldMap<T> and PagedResult<T>.
---

# .NET DataTable Query Pattern (`API/`)

1. **Define a `DataTableFieldMap<TEntity>`** in `<Entity>Models.cs` (for example `AdminCategoryModels.cs`):
   - Register allow-listed fields via `.AddString(...)`, `.AddDecimal(...)`, `.AddInt(...)`, `.AddBool(...)`, `.AddDateTime(...)`.
   - Mark searchable text fields with `searchable: true`.
2. **Implement `List<Entity>PagedHandler.cs`**:
   - Request record implements `IRequest<Response<PagedResult<SummaryDto>>>` and `IDataTablePagedRequest` (no `= null` defaults on positional parameters).
   - Validator calls `this.AddOffsetPagingRules()`.
   - Handler applies `EntityDataTableMap.Instance.Apply(db.<Entities>.AsNoTracking(), request)`, counts total, and returns `PagedResult<T>(items, page, pageSize, total)`.
3. **Supported Filter Operators**: `contains`, `eq`, `in`, `gte`, `lte`, `between`.
4. **Controller Binding**:
   - Bind `[FromQuery] int page = 1, [FromQuery] int pageSize = 10, [FromQuery] string? search = null, [FromQuery] string? sortBy = null, [FromQuery] string? sortDir = null, [FromQuery] List<ColumnFilterRule>? filters = null`.
