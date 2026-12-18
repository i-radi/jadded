using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;

namespace Jadded.Application.Features.Geo;

public sealed class JoinGeoWaitlistHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<JoinGeoWaitlistRequest, Response<JoinGeoWaitlistResponse>>
{
    public async Task<Response<JoinGeoWaitlistResponse>> Handle(
        JoinGeoWaitlistRequest request,
        CancellationToken cancellationToken)
    {
        var governorate = await db.Governorates
            .AsNoTracking()
            .FirstOrDefaultAsync(g => g.Id == request.GovernorateId, cancellationToken);

        if (governorate is null)
        {
            return NotFound<JoinGeoWaitlistResponse>(
                "Governorate not found.",
                ApiErrorCodes.GovernorateNotFound);
        }

        District? district = null;
        if (request.DistrictId.HasValue)
        {
            district = await db.Districts
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    d => d.Id == request.DistrictId.Value && d.GovernorateId == request.GovernorateId,
                    cancellationToken);

            if (district is null)
            {
                return NotFound<JoinGeoWaitlistResponse>(
                    "District not found.",
                    ApiErrorCodes.DistrictNotFound);
            }
        }

        var isTargetActive = district is not null
            ? governorate.IsActive && district.IsActive
            : governorate.IsActive;
        if (isTargetActive)
        {
            return UnprocessableEntity<JoinGeoWaitlistResponse>(
                "This geographic area is already active.",
                ApiErrorCodes.GeoAreaAlreadyActive);
        }

        var normalizedPhone = string.IsNullOrWhiteSpace(request.PhoneNumber)
            ? null
            : EgyptianPhoneHelper.Normalize(request.PhoneNumber);

        var normalizedEmail = string.IsNullOrWhiteSpace(request.Email)
            ? null
            : request.Email.Trim().ToLowerInvariant();

        Guid? userId = currentUser.IsAuthenticated ? currentUser.Id : null;

#pragma warning disable CA1304, CA1311, CA1862
        var existing = await db.GeoWaitlist
            .AsNoTracking()
            .FirstOrDefaultAsync(
                w => w.GovernorateId == request.GovernorateId
                     && ((normalizedPhone != null && w.PhoneNumber == normalizedPhone)
                         || (normalizedEmail != null && w.Email != null && w.Email.ToLower() == normalizedEmail)
                         || (userId != null && w.UserId == userId)),
                cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (existing is not null)
        {
            return Success(new JoinGeoWaitlistResponse(
                existing.Id,
                existing.GovernorateId,
                existing.DistrictId,
                true));
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var entry = new GeoWaitlistEntry
        {
            Id = Guid.NewGuid(),
            GovernorateId = request.GovernorateId,
            DistrictId = request.DistrictId,
            UserId = userId,
            PhoneNumber = normalizedPhone,
            Email = normalizedEmail,
            CreatedAt = now,
            UpdatedAt = now,
        };

        db.GeoWaitlist.Add(entry);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return Success(new JoinGeoWaitlistResponse(
                entry.Id,
                entry.GovernorateId,
                entry.DistrictId,
                true));
        }

        return Created(new JoinGeoWaitlistResponse(
            entry.Id,
            entry.GovernorateId,
            entry.DistrictId,
            false));
    }
}
