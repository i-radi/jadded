using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

// CRITICAL: Must NOT implement IRollbackOnFailure so failed OTP attempt increments persist
// (ITransactionalRequest alone commits them).
// The lock serialises guesses for one email, so parallel requests cannot bypass the attempt limit.
public sealed record ResetPasswordRequest(
    string Email,
    string Code,
    string NewPassword) : IRequest<Response<ResetPasswordResponse>>, IDistributedLockRequest, ITransactionalRequest
{
    public string GetLockKey(ICurrentUser currentUser) => LockKeys.PasswordReset(Email);

    public TimeSpan LockDuration => LockDurations.Quick;
}

public sealed class ResetPasswordRequestValidator : AbstractValidator<ResetPasswordRequest>
{
    public ResetPasswordRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email is required.")
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.")
            .MaximumLength(256).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Code)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Verification code is required.")
            .Matches(@"^\d{6}$").WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Verification code must be 6 digits.");
        RuleFor(x => x.NewPassword).StrongPassword();
    }
}

public sealed class ResetPasswordHandler(
    IApplicationDBContext db,
    IPasswordHasherService passwordHasher,
    IAccessTokenStateCheck accessTokenStateCheck,
    PasswordChangedNotifier notifier,
    IAuthThrottle throttle,
    IPessimisticLockService lockService,
    IPostCommitActions postCommit,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ResetPasswordRequest, Response<ResetPasswordResponse>>
{
    public async Task<Response<ResetPasswordResponse>> Handle(ResetPasswordRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var userId = await db.Users
            .AsNoTracking()
            .Where(x => x.Email.ToLower() == normalizedEmail)
            .Select(x => (Guid?)x.Id)
            .FirstOrDefaultAsync(cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (userId is not null)
        {
            await lockService.AcquireAdvisoryLockAsync(LockKeys.UserSessions(userId.Value), cancellationToken);
        }

#pragma warning disable CA1304, CA1311, CA1862
        var user = await db.Users
            .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (user is null || user.IsBanned || !user.IsActive)
        {
            return InvalidCode();
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        var activeOtps = await db.OtpCodes
            .Where(x => x.UserId == user.Id
                        && x.Channel == OtpChannels.Email
                        && x.Purpose == OtpPurposes.ResetPassword
                        && x.ConsumedAt == null)
            .OrderByDescending(x => x.CreatedAt)
            .ToListAsync(cancellationToken);

        var otp = activeOtps.FirstOrDefault();
        if (otp is null || otp.ExpiresAt <= now || otp.AttemptCount >= otp.MaxAttempts)
        {
            return InvalidCode();
        }

        if (!EmailOtpService.VerifyHash(user.Id, OtpPurposes.ResetPassword, request.Code.Trim(), otp.CodeHash))
        {
            otp.AttemptCount += 1;
            otp.UpdatedAt = now;
            if (otp.AttemptCount >= otp.MaxAttempts)
            {
                otp.ConsumedAt = now;
            }

            await db.SaveChangesAsync(cancellationToken);
            return InvalidCode();
        }

        foreach (var active in activeOtps)
        {
            active.ConsumedAt = now;
            active.UpdatedAt = now;
        }

        user.PasswordHash = passwordHasher.HashPassword(request.NewPassword);
        // The code proved the person owns the mailbox.
        user.IsEmailVerified = true;
        user.UpdatedAt = now;

        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
            token.UpdatedAt = now;
        }

        // Every device is signed out, so none of them should keep receiving this account's notifications.
        var pushTokens = await db.DevicePushTokens
            .Where(t => t.UserId == user.Id)
            .ToListAsync(cancellationToken);
        db.DevicePushTokens.RemoveRange(pushTokens);

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = user.Id,
            Action = "PASSWORD_RESET",
            Target = $"user:{user.Id}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        await postCommit.RunAfterCommitAsync(async ct =>
        {
            accessTokenStateCheck.InvalidateUser(user.Id);
            await throttle.ResetAsync(ThrottleScopes.Login, normalizedEmail, null, ct);
            await throttle.ResetAsync(ThrottleScopes.ResetRequest, normalizedEmail, null, ct);
            await notifier.TrySendAsync(user.Id, user.Email, ct);
        });

        return Success(new ResetPasswordResponse(true));
    }

    private Response<ResetPasswordResponse> InvalidCode() =>
        BadRequest<ResetPasswordResponse>("Invalid or expired verification code.", ApiErrorCodes.OtpInvalidOrExpired);
}
