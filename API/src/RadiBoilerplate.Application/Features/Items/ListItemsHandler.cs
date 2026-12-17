using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Items;

namespace RadiBoilerplate.Application.Features.Items;

public sealed record ListItemsRequest(
    string? Search,
    string? Status,
    int? Limit,
    string? Cursor) : IRequest<Response<List<ItemSummaryResponse>>>, IKeysetPagedRequest;

public sealed record ItemSummaryResponse(
    Guid Id,
    string Code,
    string Name,
    string? Description,
    string Status,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed class ListItemsRequestValidator : AbstractValidator<ListItemsRequest>
{
    public ListItemsRequestValidator()
    {
        this.AddDateTimePagingRules();

        RuleFor(x => x.Search).OptionalText("Search", 120);

        RuleFor(x => x.Status)
            .Must(s => s is null || SampleItemStatuses.All.Contains(s.Trim().ToLowerInvariant()))
            .When(x => !string.IsNullOrWhiteSpace(x.Status))
            .WithErrorCode("INVALID_STATUS")
            .WithMessage("Status must be active or archived");
    }
}

public sealed class ListItemsHandler(
    IApplicationDBContext db,
    IRequestHeaderAccessor headers)
    : ResponseHandler, IRequestHandler<ListItemsRequest, Response<List<ItemSummaryResponse>>>
{
    private const int DefaultLimit = 20;

    public async Task<Response<List<ItemSummaryResponse>>> Handle(ListItemsRequest request, CancellationToken cancellationToken)
    {
        var query = db.SampleItems.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            var status = request.Status.Trim().ToLowerInvariant();
            query = query.Where(x => x.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var term = request.Search.Trim().ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
            query = query.Where(x =>
                x.Code.ToLower().Contains(term)
                || x.Name.ToLower().Contains(term));
#pragma warning restore CA1304, CA1311, CA1862
        }

        if (KeysetCursor.TryDecode(request.Cursor, out DateTime cursorAt, out Guid cursorId))
        {
            query = query.Where(x =>
                x.CreatedAt < cursorAt
                || (x.CreatedAt == cursorAt && x.Id.CompareTo(cursorId) < 0));
        }

        var limit = request.Limit ?? DefaultLimit;

        var rows = await query
            .OrderByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.Id)
            .Take(limit + 1)
            .Select(x => new ItemSummaryResponse(
                x.Id,
                x.Code,
                x.Name,
                x.Description,
                x.Status,
                x.CreatedAt,
                x.UpdatedAt))
            .ToListAsync(cancellationToken);

        KeysetCursor.ApplyNextCursor(rows, limit, headers, r => KeysetCursor.Encode(r.CreatedAt, r.Id));

        return Success(rows);
    }
}
