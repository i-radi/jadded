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

public sealed record ToggleGovernorateRequest(
    Guid GovernorateId,
    bool IsActive) : IRequest<Response<AdminGovernorateSummaryDto>>, ITransactionalRequest;

public sealed class ToggleGovernorateRequestValidator : AbstractValidator<ToggleGovernorateRequest>
{
    public ToggleGovernorateRequestValidator()
    {
        RuleFor(x => x.GovernorateId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class ToggleGovernorateHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ToggleGovernorateRequest, Response<AdminGovernorateSummaryDto>>
{
    public async Task<Response<AdminGovernorateSummaryDto>> Handle(
        ToggleGovernorateRequest request,
        CancellationToken cancellationToken)
    {
        var gov = await db.Governorates
            .FirstOrDefaultAsync(x => x.Id == request.GovernorateId, cancellationToken);

        if (gov is null)
        {
            return NotFound<AdminGovernorateSummaryDto>(
                "Governorate not found.",
                ApiErrorCodes.GovernorateNotFound);
        }

        if (!request.IsActive && gov.IsActive)
        {
            var otherActiveCount = await db.Governorates
                .CountAsync(g => g.IsActive && g.Id != gov.Id, cancellationToken);

            if (otherActiveCount == 0)
            {
                return Conflict<AdminGovernorateSummaryDto>(
                    "At least one governorate must remain active.",
                    ApiErrorCodes.LastActiveGovernorateProtected);
            }
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var previousIsActive = gov.IsActive;

        gov.IsActive = request.IsActive;
        gov.UpdatedAt = now;

        var districts = await db.Districts
            .Where(d => d.GovernorateId == gov.Id)
            .ToListAsync(cancellationToken);

        foreach (var district in districts)
        {
            district.IsActive = request.IsActive;
            district.UpdatedAt = now;
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "GEO_GOVERNORATE_TOGGLED",
            Target = $"governorate:{gov.Id}",
            OldValue = previousIsActive.ToString(),
            NewValue = request.IsActive.ToString(),
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        var waitlistCount = await db.GeoWaitlist
            .CountAsync(w => w.GovernorateId == gov.Id, cancellationToken);

        return Success(new AdminGovernorateSummaryDto(
            gov.Id,
            gov.NameAr,
            gov.NameEn,
            gov.Slug,
            gov.Latitude,
            gov.Longitude,
            gov.IsActive,
            gov.DisplayOrder,
            districts.Count,
            request.IsActive ? districts.Count : 0,
            waitlistCount));
    }
}
