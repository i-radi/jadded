using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record ForgotPasswordRequest(string Email) : IRequest<Response<ForgotPasswordResponse>>;

public sealed class ForgotPasswordRequestValidator : AbstractValidator<ForgotPasswordRequest>
{
    public ForgotPasswordRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email is required.")
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.")
            .MaximumLength(256).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed partial class ForgotPasswordHandler(
    IApplicationDBContext db,
    EmailOtpService emailOtpService,
    ILogger<ForgotPasswordHandler> logger)
    : ResponseHandler, IRequestHandler<ForgotPasswordRequest, Response<ForgotPasswordResponse>>
{
    public async Task<Response<ForgotPasswordResponse>> Handle(ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        // Queried even without an account so both paths do the same reads.
        var retryAfter = await emailOtpService.GetRateLimitRetryAfterAsync(
            user?.Id ?? Guid.Empty, OtpPurposes.ResetPassword, cancellationToken);

        // Every outcome answers the same way so the endpoint never reveals whether an account exists.
        var response = Success(new ForgotPasswordResponse(true, EmailOtpService.CooldownSeconds));

        if (user is null || user.IsBanned || !user.IsActive || retryAfter.HasValue)
        {
            return response;
        }

        var code = await emailOtpService.PrepareOtpAsync(user, OtpPurposes.ResetPassword, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        try
        {
            await emailOtpService.SendOtpEmailAsync(user.Email, OtpPurposes.ResetPassword, code, cancellationToken);
        }
        catch (Exception ex)
        {
            // An error answer here would only ever happen for existing accounts.
            LogSendFailed(logger, ex, user.Id);
        }

        return response;
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Failed to send password reset code for user {UserId}")]
    private static partial void LogSendFailed(ILogger logger, Exception ex, Guid userId);
}
