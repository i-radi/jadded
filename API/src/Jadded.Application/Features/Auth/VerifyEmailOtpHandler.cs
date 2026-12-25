using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

// CRITICAL: Must NOT implement IRollbackOnFailure so failed OTP attempt increments persist.
public sealed record VerifyEmailOtpRequest(
    string Email,
    string Code) : IRequest<Response<AuthResponse>>;

public sealed class VerifyEmailOtpRequestValidator : AbstractValidator<VerifyEmailOtpRequest>
{
    public VerifyEmailOtpRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email is required.")
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.")
            .MaximumLength(256).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Code)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Verification code is required.")
            .Matches(@"^\d{6}$").WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Verification code must be 6 digits.");
    }
}

public sealed class VerifyEmailOtpHandler(
    IApplicationDBContext db,
    ITokenService tokenService,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<VerifyEmailOtpRequest, Response<AuthResponse>>
{
    public async Task<Response<AuthResponse>> Handle(VerifyEmailOtpRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var trimmedCode = request.Code.Trim();

#pragma warning disable CA1304, CA1311, CA1862
        var user = await db.Users
            .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (user is null || user.IsEmailVerified)
        {
            return BadRequest<AuthResponse>(
                "Invalid or expired verification code.",
                ApiErrorCodes.OtpInvalidOrExpired);
        }

        if (user.IsBanned)
        {
            return Forbidden<AuthResponse>("This account has been banned.", ApiErrorCodes.UserBanned);
        }

        if (!user.IsActive)
        {
            return Forbidden<AuthResponse>("This account is inactive.", ApiErrorCodes.AccountInactive);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        var otp = await db.OtpCodes
            .Where(x => x.UserId == user.Id
                        && x.Channel == OtpChannels.Email
                        && x.Purpose == OtpPurposes.RegisterEmail
                        && x.ConsumedAt == null)
            .OrderByDescending(x => x.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        if (otp is null || otp.ExpiresAt <= now || otp.AttemptCount >= otp.MaxAttempts)
        {
            return BadRequest<AuthResponse>(
                "Invalid or expired verification code.",
                ApiErrorCodes.OtpInvalidOrExpired);
        }

        if (!EmailOtpService.VerifyHash(user.Id, OtpPurposes.RegisterEmail, trimmedCode, otp.CodeHash))
        {
            otp.AttemptCount += 1;
            otp.UpdatedAt = now;
            if (otp.AttemptCount >= otp.MaxAttempts)
            {
                otp.ConsumedAt = now;
            }

            await db.SaveChangesAsync(cancellationToken);

            return BadRequest<AuthResponse>(
                "Invalid or expired verification code.",
                ApiErrorCodes.OtpInvalidOrExpired);
        }

        otp.ConsumedAt = now;
        otp.UpdatedAt = now;
        user.IsEmailVerified = true;
        user.UpdatedAt = now;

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
