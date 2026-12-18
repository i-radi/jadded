using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminGeo;

public sealed record ToggleDistrictRequest(
    Guid DistrictId,
    bool IsActive) : IRequest<Response<AdminDistrictSummaryDto>>, ITransactionalRequest;

public sealed class ToggleDistrictRequestValidator : AbstractValidator<ToggleDistrictRequest>
{
    public ToggleDistrictRequestValidator()
    {
        RuleFor(x => x.DistrictId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class ToggleDistrictHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ToggleDistrictRequest, Response<AdminDistrictSummaryDto>>
{
    public async Task<Response<AdminDistrictSummaryDto>> Handle(
        ToggleDistrictRequest request,
        CancellationToken cancellationToken)
    {
        var district = await db.Districts
            .FirstOrDefaultAsync(x => x.Id == request.DistrictId, cancellationToken);

        if (district is null)
        {
            return NotFound<AdminDistrictSummaryDto>(
                "District not found.",
                ApiErrorCodes.DistrictNotFound);
        }

        if (request.IsActive)
        {
            var parentIsActive = await db.Governorates
                .AsNoTracking()
                .Where(g => g.Id == district.GovernorateId)
                .Select(g => g.IsActive)
                .FirstOrDefaultAsync(cancellationToken);

            if (!parentIsActive)
            {
                return UnprocessableEntity<AdminDistrictSummaryDto>(
                    "Parent governorate must be active before enabling a district.",
                    ApiErrorCodes.GeoAreaInactive);
            }
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var previousIsActive = district.IsActive;

        district.IsActive = request.IsActive;
        district.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "GEO_DISTRICT_TOGGLED",
            Target = $"district:{district.Id}",
            OldValue = previousIsActive.ToString(),
            NewValue = request.IsActive.ToString(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var waitlistCount = await db.GeoWaitlist
            .CountAsync(w => w.DistrictId == district.Id, cancellationToken);

        return Success(new AdminDistrictSummaryDto(
            district.Id,
            district.GovernorateId,
            district.NameAr,
            district.NameEn,
            district.Slug,
            district.Latitude,
            district.Longitude,
            district.IsActive,
            district.DisplayOrder,
            waitlistCount));
    }
}
