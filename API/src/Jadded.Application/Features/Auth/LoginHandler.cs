using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record LoginRequest(
    string Email,
    string Password) : IRequest<Response<AuthResponse>>;

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email is required.")
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.");
        RuleFor(x => x.Password)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Password is required.");
    }
}

public sealed class LoginHandler(
    IApplicationDBContext db,
    IPasswordHasherService passwordHasher,
    ITokenService tokenService,
    IAuthThrottle throttle,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<LoginRequest, Response<AuthResponse>>
{
    public async Task<Response<AuthResponse>> Handle(LoginRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

        // Counted before anything is looked up, so unknown emails behave exactly like known ones.
        var clientIp = currentUser.IpAddress ?? "unknown";
        if (await throttle.ReserveAsync(ThrottleScopes.Login, normalizedEmail, clientIp, cancellationToken) is { } wait)
        {
            return TooManyRequests<AuthResponse>(
                "Too many failed attempts. Please try again later.",
                ApiErrorCodes.TooManyAttempts,
                wait);
        }

#pragma warning disable CA1304, CA1311, CA1862
        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (user is null || string.IsNullOrWhiteSpace(user.PasswordHash))
        {
            if (passwordHasher is Jadded.Application.Common.IPasswordHasherExtended ext)
            {
                ext.SpendTime();
            }

            return Unauthorized<AuthResponse>("Invalid email or password.", ApiErrorCodes.InvalidCredentials);
        }

        if (!passwordHasher.VerifyPassword(request.Password, user.PasswordHash))
        {
            return Unauthorized<AuthResponse>("Invalid email or password.", ApiErrorCodes.InvalidCredentials);
        }

        await throttle.ResetAsync(ThrottleScopes.Login, normalizedEmail, clientIp, cancellationToken);

        if (user.IsBanned)
        {
            return Forbidden<AuthResponse>("This account has been banned.", ApiErrorCodes.UserBanned);
        }

        if (!user.IsActive)
        {
            return Forbidden<AuthResponse>("This account is inactive.", ApiErrorCodes.AccountInactive);
        }

        if (!user.IsEmailVerified)
        {
            return Forbidden<AuthResponse>("Email verification is required before signing in.", ApiErrorCodes.EmailVerificationRequired);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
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

        await db.SaveChangesAsync(cancellationToken);

        return Success(await AuthMapper.ToResponseAsync(db, user, tokens, cancellationToken));
    }
}
