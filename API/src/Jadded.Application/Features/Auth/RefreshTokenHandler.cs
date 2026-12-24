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

public sealed record RefreshTokenRequest(
    string RefreshToken) : IRequest<Response<AuthResponse>>, ITransactionalRequest;

public sealed class RefreshTokenRequestValidator : AbstractValidator<RefreshTokenRequest>
{
    public RefreshTokenRequestValidator()
    {
        RuleFor(x => x.RefreshToken)
            .NotEmpty().WithErrorCode(ApiErrorCodes.InvalidRefreshToken).WithMessage("Refresh token is required.");
    }
}

public sealed class RefreshTokenHandler(
    IApplicationDBContext db,
    ITokenService tokenService,
    IPessimisticLockService lockService,
    IPostCommitActions postCommit,
    IAccessTokenStateCheck accessTokenStateCheck,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RefreshTokenRequest, Response<AuthResponse>>
{
    /// <summary>Two honest requests may race with the same token; inside this window nothing is revoked.</summary>
    public static readonly TimeSpan RotationGrace = TimeSpan.FromSeconds(30);

    public async Task<Response<AuthResponse>> Handle(RefreshTokenRequest request, CancellationToken cancellationToken)
    {
        var tokenHash = tokenService.HashRefreshToken(request.RefreshToken);

        var owner = await db.RefreshTokens
            .AsNoTracking()
            .Where(x => x.TokenHash == tokenHash)
            .Select(x => (Guid?)x.UserId)
            .FirstOrDefaultAsync(cancellationToken);

        if (owner is null)
        {
            return Unauthorized<AuthResponse>("Refresh token is invalid or expired.", ApiErrorCodes.InvalidRefreshToken);
        }

        await lockService.AcquireAdvisoryLockAsync(LockKeys.UserSessions(owner.Value), cancellationToken);

        // Read again under the lock: a password change or another refresh may just have revoked it.
        var existing = await db.RefreshTokens
            .FirstOrDefaultAsync(x => x.TokenHash == tokenHash, cancellationToken);
        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == owner.Value, cancellationToken);

        if (existing is null || user is null)
        {
            return Unauthorized<AuthResponse>("Refresh token is invalid.", ApiErrorCodes.InvalidRefreshToken);
        }

        // Check IsBanned BEFORE RevokedAt/ExpiresAt so banned users receive 403 USER_BANNED instead of 401.
        if (user.IsBanned)
        {
            return Forbidden<AuthResponse>("This account has been banned.", ApiErrorCodes.UserBanned);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        // Only a rotated token proves re-use. Logout, password change, ban and deletion revoke without
        // a replacement, and must not sign out the session that was created afterwards.
        if (existing.RevokedAt is { } rotatedAt && existing.ReplacedByTokenHash is not null && existing.ExpiresAt > now)
        {
            if (now - rotatedAt <= RotationGrace)
            {
                return Conflict<AuthResponse>(
                    "This refresh token was just rotated by another request.",
                    ApiErrorCodes.RefreshAlreadyRotated);
            }

            await RevokeEverySessionAsync(user.Id, now, cancellationToken);
            return Unauthorized<AuthResponse>("Refresh token is invalid or expired.", ApiErrorCodes.InvalidRefreshToken);
        }

        if (existing.RevokedAt is not null || existing.ExpiresAt <= now)
        {
            return Unauthorized<AuthResponse>("Refresh token is invalid or expired.", ApiErrorCodes.InvalidRefreshToken);
        }

        if (!user.IsActive)
        {
            return Forbidden<AuthResponse>("This account is inactive.", ApiErrorCodes.AccountInactive);
        }

        var newSessionId = Guid.NewGuid();
        var tokens = tokenService.GenerateTokenPair(user, newSessionId);

        existing.RevokedAt = now;
        existing.ReplacedByTokenHash = tokens.RefreshTokenHash;
        existing.UpdatedAt = now;

        db.RefreshTokens.Add(new RefreshToken
        {
            Id = newSessionId,
            UserId = user.Id,
            TokenHash = tokens.RefreshTokenHash,
            ExpiresAt = tokens.RefreshExpiresAt,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);

        return Success(await AuthMapper.ToResponseAsync(db, user, tokens, cancellationToken));
    }

    private async Task RevokeEverySessionAsync(Guid userId, DateTime now, CancellationToken cancellationToken)
    {
        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
            token.UpdatedAt = now;
        }

        var pushTokens = await db.DevicePushTokens
            .Where(t => t.UserId == userId)
            .ToListAsync(cancellationToken);
        db.DevicePushTokens.RemoveRange(pushTokens);

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = userId,
            Action = "REFRESH_TOKEN_REUSE",
            Target = $"user:{userId}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        await postCommit.RunAfterCommitAsync(_ =>
        {
            accessTokenStateCheck.InvalidateUser(userId);
            return Task.CompletedTask;
        });
    }
}
