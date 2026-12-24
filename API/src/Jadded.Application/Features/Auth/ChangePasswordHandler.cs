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

public sealed record ChangePasswordRequest(
    string CurrentPassword,
    string NewPassword) : IRequest<Response<AuthResponse>>, ITransactionalRequest;

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.CurrentPassword)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Current password is required.");
        RuleFor(x => x.NewPassword).StrongPassword();
    }
}

public sealed class ChangePasswordHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IPasswordHasherService passwordHasher,
    ITokenService tokenService,
    IAccessTokenStateCheck accessTokenStateCheck,
    PasswordChangedNotifier notifier,
    IAuthThrottle throttle,
    IPessimisticLockService lockService,
    IPostCommitActions postCommit,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ChangePasswordRequest, Response<AuthResponse>>
{
    public async Task<Response<AuthResponse>> Handle(ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        await lockService.AcquireAdvisoryLockAsync(LockKeys.UserSessions(currentUser.Id), cancellationToken);

        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return Unauthorized<AuthResponse>("User session is no longer valid.");
        }

        if (user.IsBanned)
        {
            return Forbidden<AuthResponse>("This account has been banned.", ApiErrorCodes.UserBanned);
        }

        if (!user.IsActive)
        {
            return Forbidden<AuthResponse>("This account is inactive.", ApiErrorCodes.AccountInactive);
        }

        if (string.IsNullOrWhiteSpace(user.PasswordHash))
        {
            return Conflict<AuthResponse>("This account has no password yet.", ApiErrorCodes.PasswordNotSet);
        }

        var throttleSubject = user.Id.ToString("N");
        if (await throttle.ReserveAsync(ThrottleScopes.PasswordCheck, throttleSubject, null, cancellationToken) is { } wait)
        {
            return TooManyRequests<AuthResponse>(
                "Too many failed attempts. Please try again later.",
                ApiErrorCodes.TooManyAttempts,
                wait);
        }

        if (!passwordHasher.VerifyPassword(request.CurrentPassword, user.PasswordHash))
        {
            return BadRequest<AuthResponse>("The current password is incorrect.", ApiErrorCodes.PasswordCurrentInvalid);
        }

        await throttle.ResetAsync(ThrottleScopes.PasswordCheck, throttleSubject, null, cancellationToken);

        if (passwordHasher.VerifyPassword(request.NewPassword, user.PasswordHash))
        {
            return BadRequest<AuthResponse>(
                "The new password must be different from the current one.",
                ApiErrorCodes.PasswordSameAsCurrent);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        user.PasswordHash = passwordHasher.HashPassword(request.NewPassword);
        user.UpdatedAt = now;

        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
            token.UpdatedAt = now;
        }

        // A reset code requested before the change must not be able to override the new password.
        var resetCodes = await db.OtpCodes
            .Where(x => x.UserId == user.Id
                        && x.Channel == OtpChannels.Email
                        && x.Purpose == OtpPurposes.ResetPassword
                        && x.ConsumedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var otp in resetCodes)
        {
            otp.ConsumedAt = now;
            otp.UpdatedAt = now;
        }

        // Every device, the caller's included (its app registers again), stops receiving pushes.
        var pushTokens = await db.DevicePushTokens
            .Where(t => t.UserId == user.Id)
            .ToListAsync(cancellationToken);
        db.DevicePushTokens.RemoveRange(pushTokens);

        var sessionId = Guid.NewGuid();
        var tokens = tokenService.GenerateTokenPair(user, sessionId);

        db.RefreshTokens.Add(new RefreshToken
        {
            Id = sessionId,
            UserId = user.Id,
            TokenHash = tokens.RefreshTokenHash,
            ExpiresAt = tokens.RefreshExpiresAt,
            CreatedAt = now,
            UpdatedAt = now,
        });

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = user.Id,
            Action = "PASSWORD_CHANGED",
            Target = $"user:{user.Id}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        await postCommit.RunAfterCommitAsync(async ct =>
        {
            accessTokenStateCheck.InvalidateUser(user.Id);
            await notifier.TrySendAsync(user.Id, user.Email, ct);
        });

        return Success(await AuthMapper.ToResponseAsync(db, user, tokens, cancellationToken));
    }
}
