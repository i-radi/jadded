using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.AdminGeo;

public sealed record ListAdminDistrictsRequest(Guid GovernorateId)
    : IRequest<Response<IReadOnlyList<AdminDistrictSummaryDto>>>;

public sealed class ListAdminDistrictsRequestValidator : AbstractValidator<ListAdminDistrictsRequest>
{
    public ListAdminDistrictsRequestValidator()
    {
        RuleFor(x => x.GovernorateId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class ListAdminDistrictsHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<ListAdminDistrictsRequest, Response<IReadOnlyList<AdminDistrictSummaryDto>>>
{
    public async Task<Response<IReadOnlyList<AdminDistrictSummaryDto>>> Handle(
        ListAdminDistrictsRequest request,
        CancellationToken cancellationToken)
    {
        var govExists = await db.Governorates
            .AsNoTracking()
            .AnyAsync(x => x.Id == request.GovernorateId, cancellationToken);

        if (!govExists)
        {
            return NotFound<IReadOnlyList<AdminDistrictSummaryDto>>(
                "Governorate not found.",
                ApiErrorCodes.GovernorateNotFound);
        }

        var districts = await BuildQuery(db, request.GovernorateId).ToListAsync(cancellationToken);

        return Success<IReadOnlyList<AdminDistrictSummaryDto>>(districts);
    }

    internal static IQueryable<AdminDistrictSummaryDto> BuildQuery(IApplicationDBContext db, Guid governorateId) =>
        db.Districts
            .AsNoTracking()
            .Where(d => d.GovernorateId == governorateId)
            .OrderBy(d => d.DisplayOrder)
            .ThenBy(d => d.NameEn)
            .Select(d => new AdminDistrictSummaryDto(
                d.Id,
                d.GovernorateId,
                d.NameAr,
                d.NameEn,
                d.Slug,
                d.Latitude,
                d.Longitude,
                d.IsActive,
                d.DisplayOrder,
                db.GeoWaitlist.Count(w => w.DistrictId == d.Id)));
}
