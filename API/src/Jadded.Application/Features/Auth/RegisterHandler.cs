using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record RegisterRequest(
    string FullName,
    string Email,
    string Password,
    string PhoneNumber,
    string AccountType = UserAccountTypes.Individual,
    string? ShowroomName = null,
    SignupAttribution? Attribution = null,
    string? AcceptedTermsVersion = null) : IRequest<Response<RegisterResponse>>, IRollbackOnFailure;

public sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.FullName).RequiredText("FullName", 160, "FULL_NAME_REQUIRED");
        RuleFor(x => x.Email)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email is required.")
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.")
            .MaximumLength(256).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Password).StrongPassword();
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
    EmailOtpService emailOtpService,
    IRequestHeaderAccessor headerAccessor,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RegisterRequest, Response<RegisterResponse>>
{
    public async Task<Response<RegisterResponse>> Handle(RegisterRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.AcceptedTermsVersion))
        {
            return UnprocessableEntity<RegisterResponse>(TermsAcceptance.RequiredMessage, ApiErrorCodes.TermsAcceptanceRequired);
        }

        if (request.AcceptedTermsVersion != LegalDocuments.CurrentVersion)
        {
            return Conflict<RegisterResponse>(TermsAcceptance.OutdatedMessage, ApiErrorCodes.TermsVersionOutdated);
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var existing = await db.Users
            .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (existing is not null
            && (existing.IsEmailVerified
                || string.IsNullOrWhiteSpace(existing.PasswordHash)
                || existing.IsBanned
                || !existing.IsActive))
        {
            return Conflict<RegisterResponse>(
                "An account with this email already exists.",
                ApiErrorCodes.EmailAlreadyExists);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var isMerchant = string.Equals(request.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal);

        var language = UserLanguageLookup.FromAcceptLanguage(headerAccessor.GetHeader("Accept-Language"));

        var phone = EgyptianPhoneHelper.Normalize(request.PhoneNumber);

        if (existing is not null)
        {
            var retryAfter = await emailOtpService.GetRateLimitRetryAfterAsync(existing.Id, OtpPurposes.RegisterEmail, cancellationToken);
            if (retryAfter.HasValue)
            {
                return TooManyRequests<RegisterResponse>(
                    "Please wait before requesting another verification code.",
                    ApiErrorCodes.OtpRateLimited,
                    retryAfter);
            }
        }

        if (!await PhoneNumberClaim.TryClaimAsync(db, phone, existing?.Id ?? Guid.Empty, now, cancellationToken))
        {
            return Conflict<RegisterResponse>(PhoneNumberClaim.Message, ApiErrorCodes.PhoneAlreadyInUse);
        }

        User targetUser;
        if (existing is not null)
        {
            existing.FullName = request.FullName.Trim();
            existing.PasswordHash = passwordHasher.HashPassword(request.Password);
            existing.PhoneNumber = phone;
            existing.AccountType = isMerchant ? UserAccountTypes.Merchant : UserAccountTypes.Individual;
            existing.ShowroomName = isMerchant ? request.ShowroomName?.Trim() : null;
            existing.PreferredLanguage = language;
            existing.UpdatedAt = now;
            targetUser = existing;
        }
        else
        {
            targetUser = new User
            {
                Id = Guid.NewGuid(),
                FullName = request.FullName.Trim(),
                Email = normalizedEmail,
                PasswordHash = passwordHasher.HashPassword(request.Password),
                Role = UserRoles.User,
                IsActive = true,
                IsEmailVerified = false,
                PhoneNumber = phone,
                IsPhoneVerified = false,
                AccountType = isMerchant ? UserAccountTypes.Merchant : UserAccountTypes.Individual,
                ShowroomName = isMerchant ? request.ShowroomName?.Trim() : null,
                IsVerifiedMerchant = false,
                PreferredLanguage = language,
                CreatedAt = now,
                UpdatedAt = now,
            };

            // Only here: re-registering an unverified account keeps its first values.
            request.Attribution?.ApplyTo(targetUser);
            db.Users.Add(targetUser);
        }

        TermsAcceptance.Record(db, targetUser, now);

        var code = await emailOtpService.PrepareOtpAsync(targetUser, OtpPurposes.RegisterEmail, cancellationToken);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex, PhoneNumberClaim.IndexName))
        {
            return Conflict<RegisterResponse>(PhoneNumberClaim.Message, ApiErrorCodes.PhoneAlreadyInUse);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return Conflict<RegisterResponse>(
                "An account with this email already exists.",
                ApiErrorCodes.EmailAlreadyExists);
        }

        await emailOtpService.SendOtpEmailAsync(targetUser, OtpPurposes.RegisterEmail, code, cancellationToken);

        return Created(new RegisterResponse(
            true,
            targetUser.Email,
            EmailOtpService.ExpiresInSeconds,
            EmailOtpService.CooldownSeconds));
    }
}
