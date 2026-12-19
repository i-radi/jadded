using System.Globalization;
using System.Linq.Expressions;

namespace Jadded.Application.Common;

public sealed class ColumnFilterRule
{
    public string Field { get; set; } = string.Empty;
    public string Operator { get; set; } = string.Empty;
    public string? Value { get; set; }
    public string? ValueTo { get; set; }
}

public interface IDataTablePagedRequest : IPagedRequest
{
    string? Search { get; }
    string? SortBy { get; }
    string? SortDir { get; }
    IReadOnlyList<ColumnFilterRule>? Filters { get; }
}

public sealed class DataTableFieldMap<T>
{
    private readonly Dictionary<string, Expression<Func<T, string?>>> _stringFields = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Expression<Func<T, decimal>>> _decimalFields = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Expression<Func<T, int>>> _intFields = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Expression<Func<T, bool>>> _boolFields = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Expression<Func<T, DateTime>>> _dateTimeFields = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Expression<Func<T, Guid>>> _guidFields = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Func<IQueryable<T>, bool, IOrderedQueryable<T>>> _sorts = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<Expression<Func<T, string?>>> _searchFields = [];
    private Func<IQueryable<T>, IOrderedQueryable<T>>? _defaultSort;

    public DataTableFieldMap<T> AddString(string name, Expression<Func<T, string?>> selector, bool searchable = false)
    {
        _stringFields[name] = selector;
        _sorts[name] = (q, desc) => desc ? q.OrderByDescending(selector) : q.OrderBy(selector);
        if (searchable)
        {
            _searchFields.Add(selector);
        }

        return this;
    }

    public DataTableFieldMap<T> AddDecimal(string name, Expression<Func<T, decimal>> selector)
    {
        _decimalFields[name] = selector;
        _sorts[name] = (q, desc) => desc ? q.OrderByDescending(selector) : q.OrderBy(selector);
        return this;
    }

    public DataTableFieldMap<T> AddInt(string name, Expression<Func<T, int>> selector)
    {
        _intFields[name] = selector;
        _sorts[name] = (q, desc) => desc ? q.OrderByDescending(selector) : q.OrderBy(selector);
        return this;
    }

    public DataTableFieldMap<T> AddBool(string name, Expression<Func<T, bool>> selector)
    {
        _boolFields[name] = selector;
        _sorts[name] = (q, desc) => desc ? q.OrderByDescending(selector) : q.OrderBy(selector);
        return this;
    }

    public DataTableFieldMap<T> AddDateTime(string name, Expression<Func<T, DateTime>> selector, bool isDefaultDesc = false)
    {
        _dateTimeFields[name] = selector;
        _sorts[name] = (q, desc) => desc ? q.OrderByDescending(selector) : q.OrderBy(selector);
        if (isDefaultDesc)
        {
            _defaultSort = q => q.OrderByDescending(selector);
        }

        return this;
    }

    public DataTableFieldMap<T> AddGuid(string name, Expression<Func<T, Guid>> selector)
    {
        _guidFields[name] = selector;
        _sorts[name] = (q, desc) => desc ? q.OrderByDescending(selector) : q.OrderBy(selector);
        return this;
    }

    public IQueryable<T> Apply(IQueryable<T> query, IDataTablePagedRequest request)
    {
        query = ApplySearch(query, request.Search);
        query = ApplyFilters(query, request.Filters);
        return ApplySort(query, request.SortBy, request.SortDir);
    }

    private IQueryable<T> ApplySearch(IQueryable<T> query, string? search)
    {
        if (string.IsNullOrWhiteSpace(search) || _searchFields.Count == 0)
        {
            return query;
        }

        var term = search.Trim().ToLowerInvariant();
        var param = Expression.Parameter(typeof(T), "x");
        Expression? combined = null;

        var toLowerMethod = typeof(string).GetMethod(nameof(string.ToLower), Type.EmptyTypes)!;
        var containsMethod = typeof(string).GetMethod(nameof(string.Contains), [typeof(string)])!;
        var termConst = Expression.Constant(term);

        foreach (var fieldExpr in _searchFields)
        {
            var body = ReplaceParameter(fieldExpr.Body, fieldExpr.Parameters[0], param);
            var notNull = Expression.NotEqual(body, Expression.Constant(null, typeof(string)));
            var lowered = Expression.Call(body, toLowerMethod);
            var contains = Expression.Call(lowered, containsMethod, termConst);
            var predicate = Expression.AndAlso(notNull, contains);
            combined = combined is null ? predicate : Expression.OrElse(combined, predicate);
        }

        return combined is null ? query : query.Where(Expression.Lambda<Func<T, bool>>(combined, param));
    }

    private IQueryable<T> ApplyFilters(IQueryable<T> query, IReadOnlyList<ColumnFilterRule>? filters)
    {
        if (filters is null || filters.Count == 0)
        {
            return query;
        }

        foreach (var rule in filters)
        {
            if (string.IsNullOrWhiteSpace(rule.Field) || string.IsNullOrWhiteSpace(rule.Operator))
            {
                continue;
            }

            var op = rule.Operator.Trim().ToLowerInvariant();
            if (_stringFields.TryGetValue(rule.Field, out var strExpr))
            {
                query = ApplyStringFilter(query, strExpr, op, rule.Value);
            }
            else if (_decimalFields.TryGetValue(rule.Field, out var decExpr))
            {
                query = ApplyDecimalFilter(query, decExpr, op, rule.Value, rule.ValueTo);
            }
            else if (_intFields.TryGetValue(rule.Field, out var intExpr))
            {
                query = ApplyIntFilter(query, intExpr, op, rule.Value, rule.ValueTo);
            }
            else if (_boolFields.TryGetValue(rule.Field, out var boolExpr))
            {
                query = ApplyBoolFilter(query, boolExpr, op, rule.Value);
            }
            else if (_dateTimeFields.TryGetValue(rule.Field, out var dtExpr))
            {
                query = ApplyDateTimeFilter(query, dtExpr, op, rule.Value, rule.ValueTo);
            }
            else if (_guidFields.TryGetValue(rule.Field, out var guidExpr))
            {
                query = ApplyGuidFilter(query, guidExpr, op, rule.Value);
            }
        }

        return query;
    }

    private IQueryable<T> ApplySort(IQueryable<T> query, string? sortBy, string? sortDir)
    {
        var desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        if (!string.IsNullOrWhiteSpace(sortBy) && _sorts.TryGetValue(sortBy, out var sortFunc))
        {
            return sortFunc(query, desc);
        }

        return _defaultSort is not null ? _defaultSort(query) : query;
    }

    private static IQueryable<T> ApplyStringFilter(IQueryable<T> query, Expression<Func<T, string?>> selector, string op, string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return query;
        }

        var param = Expression.Parameter(typeof(T), "x");
        var body = ReplaceParameter(selector.Body, selector.Parameters[0], param);
        var notNull = Expression.NotEqual(body, Expression.Constant(null, typeof(string)));
        var toLowerMethod = typeof(string).GetMethod(nameof(string.ToLower), Type.EmptyTypes)!;
        var lowered = Expression.Call(body, toLowerMethod);

        Expression? condition = null;
        if (op == "contains")
        {
            var containsMethod = typeof(string).GetMethod(nameof(string.Contains), [typeof(string)])!;
            var term = Expression.Constant(value.Trim().ToLowerInvariant());
            condition = Expression.AndAlso(notNull, Expression.Call(lowered, containsMethod, term));
        }
        else if (op == "eq")
        {
            var term = Expression.Constant(value.Trim().ToLowerInvariant());
            condition = Expression.AndAlso(notNull, Expression.Equal(lowered, term));
        }
        else if (op == "in")
        {
            var values = value.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(v => v.ToLowerInvariant())
                .Distinct(StringComparer.Ordinal)
                .ToList();

            if (values.Count == 0)
            {
                return query;
            }

            var containsMethod = typeof(List<string>).GetMethod(nameof(List<string>.Contains), [typeof(string)])!;
            var listConst = Expression.Constant(values);
            condition = Expression.AndAlso(notNull, Expression.Call(listConst, containsMethod, lowered));
        }

        return condition is null ? query : query.Where(Expression.Lambda<Func<T, bool>>(condition, param));
    }

    private static IQueryable<T> ApplyDecimalFilter(IQueryable<T> query, Expression<Func<T, decimal>> selector, string op, string? value, string? valueTo)
    {
        var param = Expression.Parameter(typeof(T), "x");
        var body = ReplaceParameter(selector.Body, selector.Parameters[0], param);

        Expression? condition = null;
        if (op == "eq" && decimal.TryParse(value, NumberStyles.Any, CultureInfo.InvariantCulture, out var eqVal))
        {
            condition = Expression.Equal(body, Expression.Constant(eqVal));
        }
        else if (op == "gte" && decimal.TryParse(value, NumberStyles.Any, CultureInfo.InvariantCulture, out var gteVal))
        {
            condition = Expression.GreaterThanOrEqual(body, Expression.Constant(gteVal));
        }
        else if (op == "lte" && decimal.TryParse(value, NumberStyles.Any, CultureInfo.InvariantCulture, out var lteVal))
        {
            condition = Expression.LessThanOrEqual(body, Expression.Constant(lteVal));
        }
        else if (op == "between")
        {
            if (decimal.TryParse(value, NumberStyles.Any, CultureInfo.InvariantCulture, out var minVal))
            {
                condition = Expression.GreaterThanOrEqual(body, Expression.Constant(minVal));
            }

            if (decimal.TryParse(valueTo, NumberStyles.Any, CultureInfo.InvariantCulture, out var maxVal))
            {
                var upper = Expression.LessThanOrEqual(body, Expression.Constant(maxVal));
                condition = condition is null ? upper : Expression.AndAlso(condition, upper);
            }
        }

        return condition is null ? query : query.Where(Expression.Lambda<Func<T, bool>>(condition, param));
    }

    private static IQueryable<T> ApplyGuidFilter(IQueryable<T> query, Expression<Func<T, Guid>> selector, string op, string? value)
    {
        if (!Guid.TryParse(value, out var parsed))
        {
            return query;
        }

        var param = Expression.Parameter(typeof(T), "x");
        var body = ReplaceParameter(selector.Body, selector.Parameters[0], param);

        Expression? condition = op switch
        {
            "eq" or "equals" => Expression.Equal(body, Expression.Constant(parsed)),
            "neq" => Expression.NotEqual(body, Expression.Constant(parsed)),
            _ => null,
        };

        return condition is null ? query : query.Where(Expression.Lambda<Func<T, bool>>(condition, param));
    }

    private static IQueryable<T> ApplyIntFilter(IQueryable<T> query, Expression<Func<T, int>> selector, string op, string? value, string? valueTo)
    {
        var param = Expression.Parameter(typeof(T), "x");
        var body = ReplaceParameter(selector.Body, selector.Parameters[0], param);

        Expression? condition = null;
        if (op == "eq" && int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var eqVal))
        {
            condition = Expression.Equal(body, Expression.Constant(eqVal));
        }
        else if (op == "gte" && int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var gteVal))
        {
            condition = Expression.GreaterThanOrEqual(body, Expression.Constant(gteVal));
        }
        else if (op == "lte" && int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var lteVal))
        {
            condition = Expression.LessThanOrEqual(body, Expression.Constant(lteVal));
        }
        else if (op == "between")
        {
            if (int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var minVal))
            {
                condition = Expression.GreaterThanOrEqual(body, Expression.Constant(minVal));
            }

            if (int.TryParse(valueTo, NumberStyles.Integer, CultureInfo.InvariantCulture, out var maxVal))
            {
                var upper = Expression.LessThanOrEqual(body, Expression.Constant(maxVal));
                condition = condition is null ? upper : Expression.AndAlso(condition, upper);
            }
        }

        return condition is null ? query : query.Where(Expression.Lambda<Func<T, bool>>(condition, param));
    }

    private static IQueryable<T> ApplyBoolFilter(IQueryable<T> query, Expression<Func<T, bool>> selector, string op, string? value)
    {
        if (op != "eq" || !bool.TryParse(value, out var boolVal))
        {
            return query;
        }

        var param = Expression.Parameter(typeof(T), "x");
        var body = ReplaceParameter(selector.Body, selector.Parameters[0], param);
        return query.Where(Expression.Lambda<Func<T, bool>>(Expression.Equal(body, Expression.Constant(boolVal)), param));
    }

    private static IQueryable<T> ApplyDateTimeFilter(IQueryable<T> query, Expression<Func<T, DateTime>> selector, string op, string? value, string? valueTo)
    {
        var param = Expression.Parameter(typeof(T), "x");
        var body = ReplaceParameter(selector.Body, selector.Parameters[0], param);

        Expression? condition = null;
        if (op == "gte" && DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var gteVal))
        {
            condition = Expression.GreaterThanOrEqual(body, Expression.Constant(gteVal.UtcDateTime));
        }
        else if (op == "lte" && DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var lteVal))
        {
            condition = Expression.LessThanOrEqual(body, Expression.Constant(lteVal.UtcDateTime));
        }
        else if (op == "between")
        {
            if (DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var minVal))
            {
                condition = Expression.GreaterThanOrEqual(body, Expression.Constant(minVal.UtcDateTime));
            }

            if (DateTimeOffset.TryParse(valueTo, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var maxVal))
            {
                var upper = Expression.LessThanOrEqual(body, Expression.Constant(maxVal.UtcDateTime));
                condition = condition is null ? upper : Expression.AndAlso(condition, upper);
            }
        }

        return condition is null ? query : query.Where(Expression.Lambda<Func<T, bool>>(condition, param));
    }

    private static Expression ReplaceParameter(Expression expression, ParameterExpression source, ParameterExpression target) =>
        new ParameterReplacer(source, target).Visit(expression);

    private sealed class ParameterReplacer(ParameterExpression source, ParameterExpression target) : ExpressionVisitor
    {
        protected override Expression VisitParameter(ParameterExpression node) =>
            node == source ? target : base.VisitParameter(node);
    }
}
