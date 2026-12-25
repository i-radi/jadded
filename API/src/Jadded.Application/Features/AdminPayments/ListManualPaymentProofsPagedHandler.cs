using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.AdminPayments;

public sealed record ListManualPaymentProofsPagedRequest(
    int Page,
    int PageSize,
    string? Status,
    string? Search)
    : IRequest<Response<PagedResult<AdminManualPaymentProofDto>>>, IPagedRequest;

public sealed class ListManualPaymentProofsPagedRequestValidator : AbstractValidator<ListManualPaymentProofsPagedRequest>
{
    public ListManualPaymentProofsPagedRequestValidator()
    {
        this.AddOffsetPagingRules();
    }
}

public sealed class ListManualPaymentProofsPagedHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListManualPaymentProofsPagedRequest, Response<PagedResult<AdminManualPaymentProofDto>>>
{
    public async Task<Response<PagedResult<AdminManualPaymentProofDto>>> Handle(
        ListManualPaymentProofsPagedRequest request,
        CancellationToken cancellationToken)
    {
        var query = BuildFilteredQuery(db, request);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await BuildPageQuery(db, query, request).ToListAsync(cancellationToken);

        return Success(new PagedResult<AdminManualPaymentProofDto>(items, request.Page, request.PageSize, totalCount));
    }

    internal static IQueryable<ManualPaymentProof> BuildFilteredQuery(
        IApplicationDBContext db,
        ListManualPaymentProofsPagedRequest request)
    {
        var query = db.ManualPaymentProofs.AsNoTracking();

        var status = ManualPaymentProofStatuses.All.FirstOrDefault(
            s => string.Equals(s, request.Status?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (status is not null)
        {
            query = query.Where(p => p.Status == status);
        }
        else if (!string.IsNullOrWhiteSpace(request.Status))
        {
            query = query.Where(p => false);
        }

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var term = request.Search.Trim().ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
            query = query.Where(p =>
                p.ReferenceNumber.ToLower().Contains(term)
                || db.Users.Any(u => u.Id == p.UserId
                                     && (u.FullName.ToLower().Contains(term)
                                         || u.Email.ToLower().Contains(term)
                                         || (u.PhoneNumber != null && u.PhoneNumber.Contains(term)))));
#pragma warning restore CA1304, CA1311, CA1862
        }

        // The review queue: proofs still waiting come first, longest-waiting on top.
        return query
            .OrderBy(p => p.Status == ManualPaymentProofStatuses.Pending ? 0 : 1)
            .ThenBy(p => p.CreatedAt);
    }

    internal static IQueryable<AdminManualPaymentProofDto> BuildPageQuery(
        IApplicationDBContext db,
        IQueryable<ManualPaymentProof> query,
        ListManualPaymentProofsPagedRequest request) =>
        query
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .Select(p => new AdminManualPaymentProofDto(
                p.Id,
                p.UserId,
                db.Users.Where(u => u.Id == p.UserId).Select(u => u.FullName).FirstOrDefault() ?? string.Empty,
                db.Users.Where(u => u.Id == p.UserId).Select(u => u.Email).FirstOrDefault() ?? string.Empty,
                db.Users.Where(u => u.Id == p.UserId).Select(u => u.PhoneNumber).FirstOrDefault(),
                db.SubscriptionPlans.Where(x => x.Id == p.PlanId).Select(x => x.Code).FirstOrDefault() ?? string.Empty,
                db.SubscriptionPlans.Where(x => x.Id == p.PlanId).Select(x => x.NameAr).FirstOrDefault() ?? string.Empty,
                db.SubscriptionPlans.Where(x => x.Id == p.PlanId).Select(x => x.NameEn).FirstOrDefault() ?? string.Empty,
                p.Method,
                p.AmountEgp,
                p.ReferenceNumber,
                PaymentProofStorage.ApiUrlForKey(p.ScreenshotStorageKey),
                p.Status,
                p.AdminNote,
                p.ReviewedAt,
                p.CreatedAt));
}
