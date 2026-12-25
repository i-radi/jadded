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

public sealed record UpdateProfileRequest(
    string FullName,
    string PhoneNumber,
    string AccountType,
    string? ShowroomName) : IRequest<Response<AuthUserDto>>, IRollbackOnFailure;

public sealed class UpdateProfileRequestValidator : AbstractValidator<UpdateProfileRequest>
{
    public UpdateProfileRequestValidator()
    {
        RuleFor(x => x.FullName).RequiredText("FullName", 160, "FULL_NAME_REQUIRED");
        RuleFor(x => x.PhoneNumber)
            .Must(EgyptianPhoneHelper.IsValid)
            .WithErrorCode(ApiErrorCodes.InvalidPhoneNumber)
            .WithMessage("PhoneNumber must be a valid Egyptian mobile number.");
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

public sealed class UpdateProfileHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateProfileRequest, Response<AuthUserDto>>
{
    public async Task<Response<AuthUserDto>> Handle(UpdateProfileRequest request, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<AuthUserDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (user.IsBanned)
        {
            return Forbidden<AuthUserDto>("This account has been banned.", ApiErrorCodes.UserBanned);
        }

        var normalizedPhone = EgyptianPhoneHelper.Normalize(request.PhoneNumber);
        var phoneChanged = !string.Equals(user.PhoneNumber, normalizedPhone, StringComparison.Ordinal);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (phoneChanged && !await PhoneNumberClaim.TryClaimAsync(db, normalizedPhone, user.Id, now, cancellationToken))
        {
            return Conflict<AuthUserDto>(PhoneNumberClaim.Message, ApiErrorCodes.PhoneAlreadyInUse);
        }

        user.FullName = request.FullName.Trim();
        user.PhoneNumber = normalizedPhone;
        if (phoneChanged)
        {
            user.IsPhoneVerified = false;
        }

        // Merchants cannot self-downgrade to Individual once classified as Merchant.
        if (string.Equals(user.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal) ||
            string.Equals(request.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal))
        {
            var wasIndividual = !string.Equals(user.AccountType, UserAccountTypes.Merchant, StringComparison.Ordinal);
            user.AccountType = UserAccountTypes.Merchant;
            if (!string.IsNullOrWhiteSpace(request.ShowroomName))
            {
                user.ShowroomName = request.ShowroomName.Trim();
            }

            if (wasIndividual)
            {
                user.IsVerifiedMerchant = false;
                user.MerchantVerifiedAt = null;
            }
        }

        user.UpdatedAt = now;
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex, PhoneNumberClaim.IndexName))
        {
            return Conflict<AuthUserDto>(PhoneNumberClaim.Message, ApiErrorCodes.PhoneAlreadyInUse);
        }

        return Success(await AuthMapper.ToDtoAsync(db, user, cancellationToken));
    }
}
