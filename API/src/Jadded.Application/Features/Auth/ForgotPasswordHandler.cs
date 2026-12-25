using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record ForgotPasswordRequest(string Email) : IRequest<Response<ForgotPasswordResponse>>, IDistributedLockRequest
{
    public string GetLockKey(ICurrentUser currentUser) => LockKeys.PasswordForgot(Email);

    public TimeSpan LockDuration => LockDurations.Quick;
}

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
    IAuthThrottle throttle,
    IBackgroundWorkDispatcher dispatcher,
    IRequestHeaderAccessor headerAccessor,
    ICurrentUser currentUser,
    IOptions<AuthOptions> authOptions,
    TimeProvider timeProvider,
    ILogger<ForgotPasswordHandler> logger)
    : ResponseHandler, IRequestHandler<ForgotPasswordRequest, Response<ForgotPasswordResponse>>
{
    public async Task<Response<ForgotPasswordResponse>> Handle(ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        var started = timeProvider.GetTimestamp();
        var response = await RequestCodeAsync(request, cancellationToken);

        // Waiting (rather than answering while the work runs) also keeps CPU allocated on Cloud Run.
        var remaining = TimeSpan.FromSeconds(authOptions.Value.ForgotPasswordFloorSeconds) - timeProvider.GetElapsedTime(started);
        if (remaining > TimeSpan.Zero)
        {
            await Task.Delay(remaining, timeProvider, cancellationToken);
        }

        return response;
    }

    private async Task<Response<ForgotPasswordResponse>> RequestCodeAsync(ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var clientIp = currentUser.IpAddress ?? "unknown";
        if (await throttle.ReserveAsync(ThrottleScopes.ResetRequest, normalizedEmail, clientIp, cancellationToken) is { } wait)
        {
            return TooManyRequests<ForgotPasswordResponse>(
                "Too many requests. Please try again later.",
                ApiErrorCodes.TooManyAttempts,
                wait);
        }

#pragma warning disable CA1304, CA1311, CA1862
        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (user is { IsBanned: false, IsActive: true })
        {
            var userId = user.Id;
            var acceptLanguage = headerAccessor.GetHeader("Accept-Language");
            var log = logger;
            dispatcher.Enqueue((services, ct) => SendCodeAsync(services, userId, acceptLanguage, log, ct));
        }

        // Every outcome answers the same way so the endpoint never reveals whether an account exists.
        return Success(new ForgotPasswordResponse(true, EmailOtpService.CooldownSeconds));
    }

    private static async Task SendCodeAsync(
        IServiceProvider services,
        Guid userId,
        string? acceptLanguage,
        ILogger logger,
        CancellationToken cancellationToken)
    {
        try
        {
            var db = services.GetRequiredService<IApplicationDBContext>();
            var emailOtpService = services.GetRequiredService<EmailOtpService>();

            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == userId, cancellationToken);
            if (user is null
                || await emailOtpService.GetRateLimitRetryAfterAsync(userId, OtpPurposes.ResetPassword, cancellationToken) is not null)
            {
                return;
            }

            var code = await emailOtpService.PrepareOtpAsync(user, OtpPurposes.ResetPassword, cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
            await emailOtpService.SendOtpEmailAsync(user, OtpPurposes.ResetPassword, code, acceptLanguage, cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogSendFailed(logger, ex, userId);
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Failed to send password reset code for user {UserId}")]
    private static partial void LogSendFailed(ILogger logger, Exception ex, Guid userId);
}
