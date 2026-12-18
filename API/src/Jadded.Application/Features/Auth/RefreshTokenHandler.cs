using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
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
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RefreshTokenRequest, Response<AuthResponse>>
{
    public async Task<Response<AuthResponse>> Handle(RefreshTokenRequest request, CancellationToken cancellationToken)
    {
        var tokenHash = tokenService.HashRefreshToken(request.RefreshToken);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var existing = await db.RefreshTokens
            .FirstOrDefaultAsync(x => x.TokenHash == tokenHash, cancellationToken);

        if (existing is null)
        {
            return Unauthorized<AuthResponse>("Refresh token is invalid or expired.", ApiErrorCodes.InvalidRefreshToken);
        }

        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == existing.UserId, cancellationToken);

        if (user is null)
        {
            return Unauthorized<AuthResponse>("Refresh token is invalid.", ApiErrorCodes.InvalidRefreshToken);
        }

        // Check IsBanned BEFORE RevokedAt/ExpiresAt so banned users receive 403 USER_BANNED instead of 401.
        if (user.IsBanned)
        {
            return Forbidden<AuthResponse>("This account has been banned.", ApiErrorCodes.UserBanned);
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

        return Success(AuthMapper.ToResponse(user, tokens));
    }
}
