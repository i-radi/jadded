using FluentValidation;
using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Geo;

public sealed record DistrictCatalogDto(
    Guid Id,
    Guid GovernorateId,
    string NameAr,
    string NameEn,
    string Slug,
    decimal Latitude,
    decimal Longitude,
    bool IsActive,
    int DisplayOrder);

public sealed record GovernorateCatalogDto(
    Guid Id,
    string NameAr,
    string NameEn,
    string Slug,
    decimal Latitude,
    decimal Longitude,
    bool IsActive,
    int DisplayOrder,
    List<DistrictCatalogDto> Districts);

public sealed record JoinGeoWaitlistRequest(
    Guid GovernorateId,
    Guid? DistrictId,
    string? PhoneNumber,
    string? Email) : IRequest<Response<JoinGeoWaitlistResponse>>, ITransactionalRequest;

public sealed class JoinGeoWaitlistRequestValidator : AbstractValidator<JoinGeoWaitlistRequest>
{
    public JoinGeoWaitlistRequestValidator()
    {
        RuleFor(x => x.GovernorateId)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("GovernorateId is required.");

        RuleFor(x => x.PhoneNumber)
            .Must(EgyptianPhoneHelper.IsValid)
            .WithErrorCode(ApiErrorCodes.InvalidPhoneNumber)
            .WithMessage("PhoneNumber must be a valid Egyptian mobile number (e.g. 01012345678 or +201012345678).")
            .When(x => !string.IsNullOrWhiteSpace(x.PhoneNumber));

        RuleFor(x => x.Email)
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.")
            .MaximumLength(256).WithErrorCode(ApiErrorCodes.ValidationError)
            .When(x => !string.IsNullOrWhiteSpace(x.Email));

        RuleFor(x => x)
            .Must(x => !string.IsNullOrWhiteSpace(x.PhoneNumber) || !string.IsNullOrWhiteSpace(x.Email))
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Either PhoneNumber or Email is required.");
    }
}

public sealed record JoinGeoWaitlistResponse(
    Guid Id,
    Guid GovernorateId,
    Guid? DistrictId,
    bool AlreadyJoined);
