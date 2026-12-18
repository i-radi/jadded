using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Geo;

public static class GeoGuards
{
    public static async Task<Response<T>?> RequireActiveDistrictAsync<T>(
        IApplicationDBContext db,
        ResponseHandler responses,
        Guid districtId,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(responses);

        var row = await db.Districts
            .AsNoTracking()
            .Where(d => d.Id == districtId)
            .Select(d => new
            {
                d.IsActive,
                GovernorateIsActive = db.Governorates
                    .Where(g => g.Id == d.GovernorateId)
                    .Select(g => g.IsActive)
                    .FirstOrDefault(),
            })
            .FirstOrDefaultAsync(ct);

        if (row is null)
        {
            return responses.NotFound<T>("District not found.", ApiErrorCodes.DistrictNotFound);
        }

        if (!row.IsActive || !row.GovernorateIsActive)
        {
            return responses.UnprocessableEntity<T>(
                "This geographic area is not active yet.",
                ApiErrorCodes.GeoAreaInactive);
        }

        return null;
    }
}
