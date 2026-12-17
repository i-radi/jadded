using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record RegisterRequest(
    string FullName,
    string Email,
    string Password,
    string PhoneNumber,
    string AccountType = UserAccountTypes.Individual,
    string? ShowroomName = null) : IRequest<Response<AuthResponse>>, ITransactionalRequest;

public sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.FullName).RequiredText("FullName", 160, "FULL_NAME_REQUIRED");
        RuleFor(x => x.Email)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email is required.")
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.")
            .MaximumLength(256).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Password)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Password is required.")
            .MinimumLength(8).WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Password must be at least 8 characters.")
            .MaximumLength(128).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.PhoneNumber)
            .Must(EgyptianPhoneHelper.IsValid)
            .WithErrorCode(ApiErrorCodes.InvalidPhoneNumber)
            .WithMessage("PhoneNumber must be a valid Egyptian mobile number (e.g. 01012345678 or +201012345678).");
        RuleFor(x => x.AccountType)
            .Must(type => UserAccountTypes.All.Contains(type))
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("AccountType must be Individual or Merchant.");
        RuleFor(x => x.ShowroomName)
            .NotEmpty()
            .WithErrorCode(ApiErrorCodes.ShowroomNameRequired)
            .WithMessage("ShowroomName is required for Merchant accounts.")
            .MinimumLength(2)
            .WithErrorCode(ApiErrorCodes.ShowroomNameRequired)
            .MaximumLength(160)
            .WithErrorCode(ApiErrorCodes.ShowroomNameRequired)
            .When(x => string.Equals(x.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal));
    }
}

public sealed class RegisterHandler(
    IApplicationDBContext db,
    IPasswordHasherService passwordHasher,
    ITokenService tokenService,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RegisterRequest, Response<AuthResponse>>
{
    public async Task<Response<AuthResponse>> Handle(RegisterRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var exists = await db.Users
            .AsNoTracking()
            .AnyAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (exists)
        {
            return Conflict<AuthResponse>(
                "An account with this email already exists.",
                ApiErrorCodes.EmailAlreadyExists);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var isMerchant = string.Equals(request.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal);
        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = request.FullName.Trim(),
            Email = normalizedEmail,
            PasswordHash = passwordHasher.HashPassword(request.Password),
            Role = UserRoles.User,
            IsActive = true,
            PhoneNumber = EgyptianPhoneHelper.Normalize(request.PhoneNumber),
            IsPhoneVerified = false,
            AccountType = isMerchant ? UserAccountTypes.Merchant : UserAccountTypes.Individual,
            ShowroomName = isMerchant ? request.ShowroomName?.Trim() : null,
            IsVerifiedMerchant = false,
            CreatedAt = now,
            UpdatedAt = now,
        };

        var sessionId = Guid.NewGuid();
        var tokens = tokenService.GenerateTokenPair(user, sessionId);

        var refreshEntity = new RefreshToken
        {
            Id = sessionId,
            UserId = user.Id,
            TokenHash = tokens.RefreshTokenHash,
            ExpiresAt = tokens.RefreshExpiresAt,
            CreatedAt = now,
            UpdatedAt = now,
        };

        db.Users.Add(user);
        db.RefreshTokens.Add(refreshEntity);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return Conflict<AuthResponse>(
                "An account with this email already exists.",
                ApiErrorCodes.EmailAlreadyExists);
        }

        return Created(AuthMapper.ToResponse(user, tokens));
    }
}
