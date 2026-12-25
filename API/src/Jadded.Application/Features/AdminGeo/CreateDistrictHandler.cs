using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Geo;

namespace Jadded.Application.Features.AdminGeo;

public sealed record CreateDistrictRequest(
    Guid GovernorateId,
    string NameAr,
    string NameEn,
    string Slug,
    decimal Latitude,
    decimal Longitude,
    int DisplayOrder,
    bool IsActive) : IRequest<Response<AdminDistrictSummaryDto>>, ITransactionalRequest;

public sealed class CreateDistrictRequestValidator : AbstractValidator<CreateDistrictRequest>
{
    public CreateDistrictRequestValidator()
    {
        RuleFor(x => x.GovernorateId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        DistrictRules.AddBodyRules(this, x => x.NameAr, x => x.NameEn, x => x.Slug, x => x.DisplayOrder);
    }
}

public sealed class CreateDistrictHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<CreateDistrictRequest, Response<AdminDistrictSummaryDto>>
{
    public async Task<Response<AdminDistrictSummaryDto>> Handle(
        CreateDistrictRequest request,
        CancellationToken cancellationToken)
    {
        if (!await db.Governorates.AsNoTracking().AnyAsync(g => g.Id == request.GovernorateId, cancellationToken))
        {
            return NotFound<AdminDistrictSummaryDto>("Governorate not found.", ApiErrorCodes.GovernorateNotFound);
        }

        if (DistrictRules.RequireCoordinatesInEgypt<AdminDistrictSummaryDto>(this, request.Latitude, request.Longitude) is { } outside)
        {
            return outside;
        }

        var id = Guid.NewGuid();
        var slug = request.Slug.Trim();
        if (await DistrictRules.SlugTakenAsync(db, slug, id, cancellationToken))
        {
            return DistrictRules.SlugDuplicate<AdminDistrictSummaryDto>(this);
        }

        // An active district may be created inside an inactive governorate: it shows once the governorate opens.
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var district = new District
        {
            Id = id,
            GovernorateId = request.GovernorateId,
            NameAr = request.NameAr.Trim(),
            NameEn = request.NameEn.Trim(),
            Slug = slug,
            Latitude = Math.Round(request.Latitude, 6),
            Longitude = Math.Round(request.Longitude, 6),
            DisplayOrder = request.DisplayOrder,
            IsActive = request.IsActive,
            CreatedAt = now,
            UpdatedAt = now,
        };
        await SlugRedirects.ReleaseAsync(db, SlugRedirect.District, district.Slug, cancellationToken);
        db.Districts.Add(district);
        db.AuditLogs.Add(DistrictRules.Audit(currentUser.Id, "DISTRICT_CREATED", district, null, now));

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return DistrictRules.SlugDuplicate<AdminDistrictSummaryDto>(this);
        }

        return Created(DistrictRules.ToDto(district, 0));
    }
}
