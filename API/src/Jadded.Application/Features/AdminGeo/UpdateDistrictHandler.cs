using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.AdminGeo;

public sealed record UpdateDistrictRequest(
    Guid DistrictId,
    string NameAr,
    string NameEn,
    string Slug,
    decimal Latitude,
    decimal Longitude,
    int DisplayOrder,
    bool IsActive) : IRequest<Response<AdminDistrictSummaryDto>>, ITransactionalRequest;

public sealed class UpdateDistrictRequestValidator : AbstractValidator<UpdateDistrictRequest>
{
    public UpdateDistrictRequestValidator()
    {
        RuleFor(x => x.DistrictId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        DistrictRules.AddBodyRules(this, x => x.NameAr, x => x.NameEn, x => x.Slug, x => x.DisplayOrder);
    }
}

public sealed class UpdateDistrictHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateDistrictRequest, Response<AdminDistrictSummaryDto>>
{
    public async Task<Response<AdminDistrictSummaryDto>> Handle(
        UpdateDistrictRequest request,
        CancellationToken cancellationToken)
    {
        var district = await db.Districts
            .FirstOrDefaultAsync(x => x.Id == request.DistrictId, cancellationToken);

        if (district is null)
        {
            return NotFound<AdminDistrictSummaryDto>("District not found.", ApiErrorCodes.DistrictNotFound);
        }

        if (DistrictRules.RequireCoordinatesInEgypt<AdminDistrictSummaryDto>(this, request.Latitude, request.Longitude) is { } outside)
        {
            return outside;
        }

        var slug = request.Slug.Trim();
        if (await DistrictRules.SlugTakenAsync(db, slug, district.Id, cancellationToken))
        {
            return DistrictRules.SlugDuplicate<AdminDistrictSummaryDto>(this);
        }

        // Only a change to active is guarded: an already active district of a closed governorate stays editable.
        if (request.IsActive && !district.IsActive
            && await DistrictRules.RequireActivationAllowedAsync<AdminDistrictSummaryDto>(
                db, this, district.GovernorateId, cancellationToken) is { } refused)
        {
            return refused;
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var oldValue = DistrictRules.Describe(district);

        await SlugRedirects.RecordAsync(db, SlugRedirect.District, district.Id, district.Slug, slug, now, cancellationToken);

        district.NameAr = request.NameAr.Trim();
        district.NameEn = request.NameEn.Trim();
        district.Slug = slug;
        district.Latitude = Math.Round(request.Latitude, 6);
        district.Longitude = Math.Round(request.Longitude, 6);
        district.DisplayOrder = request.DisplayOrder;
        district.IsActive = request.IsActive;
        district.UpdatedAt = now;

        db.AuditLogs.Add(DistrictRules.Audit(currentUser.Id, "DISTRICT_UPDATED", district, oldValue, now));

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return DistrictRules.SlugDuplicate<AdminDistrictSummaryDto>(this);
        }

        var waitlistCount = await db.GeoWaitlist
            .CountAsync(w => w.DistrictId == district.Id, cancellationToken);

        return Success(DistrictRules.ToDto(district, waitlistCount));
    }
}
