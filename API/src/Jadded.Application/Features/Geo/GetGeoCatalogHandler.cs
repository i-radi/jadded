using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Geo;

public sealed record GetGeoCatalogRequest : IRequest<Response<IReadOnlyList<GovernorateCatalogDto>>>;

public sealed class GetGeoCatalogHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<GetGeoCatalogRequest, Response<IReadOnlyList<GovernorateCatalogDto>>>
{
    public async Task<Response<IReadOnlyList<GovernorateCatalogDto>>> Handle(
        GetGeoCatalogRequest request,
        CancellationToken cancellationToken)
    {
        var governorates = await db.Governorates
            .AsNoTracking()
            .OrderByDescending(g => g.IsActive)
            .ThenBy(g => g.DisplayOrder)
            .ThenBy(g => g.NameEn)
            .Select(g => new GovernorateCatalogDto(
                g.Id,
                g.NameAr,
                g.NameEn,
                g.Slug,
                g.Latitude,
                g.Longitude,
                g.IsActive,
                g.DisplayOrder,
                g.Districts
                    .OrderByDescending(d => d.IsActive)
                    .ThenBy(d => d.DisplayOrder)
                    .ThenBy(d => d.NameEn)
                    .Select(d => new DistrictCatalogDto(
                        d.Id,
                        d.GovernorateId,
                        d.NameAr,
                        d.NameEn,
                        d.Slug,
                        d.Latitude,
                        d.Longitude,
                        d.IsActive,
                        d.DisplayOrder))
                    .ToList()))
            .ToListAsync(cancellationToken);

        return Success<IReadOnlyList<GovernorateCatalogDto>>(governorates);
    }
}
