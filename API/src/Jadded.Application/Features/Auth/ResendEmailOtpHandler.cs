using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record ResendEmailOtpRequest(string Email) : IRequest<Response<ResendEmailOtpResponse>>;

public sealed class ResendEmailOtpRequestValidator : AbstractValidator<ResendEmailOtpRequest>
{
    public ResendEmailOtpRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email is required.")
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.")
            .MaximumLength(256).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class ResendEmailOtpHandler(
    IApplicationDBContext db,
    EmailOtpService emailOtpService)
    : ResponseHandler, IRequestHandler<ResendEmailOtpRequest, Response<ResendEmailOtpResponse>>
{
    public async Task<Response<ResendEmailOtpResponse>> Handle(ResendEmailOtpRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (user is null || user.IsEmailVerified || user.IsBanned || !user.IsActive)
        {
            return Success(new ResendEmailOtpResponse(true, EmailOtpService.CooldownSeconds));
        }

        var retryAfter = await emailOtpService.GetRateLimitRetryAfterAsync(user.Id, OtpPurposes.RegisterEmail, cancellationToken);
        if (retryAfter.HasValue)
        {
            return TooManyRequests<ResendEmailOtpResponse>(
                "Please wait before requesting another verification code.",
                ApiErrorCodes.OtpRateLimited,
                retryAfter);
        }

        var code = await emailOtpService.PrepareOtpAsync(user, OtpPurposes.RegisterEmail, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await emailOtpService.SendOtpEmailAsync(user.Email, OtpPurposes.RegisterEmail, code, cancellationToken);

        return Success(new ResendEmailOtpResponse(true, EmailOtpService.CooldownSeconds));
    }
}
