using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

// CRITICAL: Must NOT implement IRollbackOnFailure so failed OTP attempt increments persist.
public sealed record VerifyWhatsappOtpRequest(string? Code) : IRequest<Response<VerifyWhatsappOtpResponse>>;

public sealed record VerifyWhatsappOtpResponse(bool IsPhoneVerified);

public sealed class VerifyWhatsappOtpHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<VerifyWhatsappOtpRequest, Response<VerifyWhatsappOtpResponse>>
{
    public async Task<Response<VerifyWhatsappOtpResponse>> Handle(VerifyWhatsappOtpRequest request, CancellationToken cancellationToken)
    {
        var code = (request.Code ?? string.Empty).Trim();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == currentUser.Id, cancellationToken);
        if (user is null || string.IsNullOrWhiteSpace(user.PhoneNumber) || code.Length != 6 || !code.All(char.IsAsciiDigit))
        {
            return Invalid();
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var otp = await db.OtpCodes
            .Where(x => x.UserId == user.Id
                        && x.Channel == OtpChannels.Whatsapp
                        && x.Purpose == OtpPurposes.VerifyWhatsappPhone
                        && x.ConsumedAt == null)
            .OrderByDescending(x => x.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        // A code is bound to the number it was sent to: changing the profile phone voids it.
        if (otp is null
            || otp.ExpiresAt <= now
            || otp.AttemptCount >= otp.MaxAttempts
            || !string.Equals(otp.Destination, user.PhoneNumber, StringComparison.Ordinal))
        {
            return Invalid();
        }

        if (!WhatsappOtpService.VerifyHash(user.Id, user.PhoneNumber, code, otp.CodeHash))
        {
            otp.AttemptCount += 1;
            otp.UpdatedAt = now;
            if (otp.AttemptCount >= otp.MaxAttempts)
            {
                otp.ConsumedAt = now;
            }

            await db.SaveChangesAsync(cancellationToken);
            return Invalid();
        }

        otp.ConsumedAt = now;
        otp.UpdatedAt = now;
        user.IsPhoneVerified = true;
        user.UpdatedAt = now;
        await db.SaveChangesAsync(cancellationToken);

        return Success(new VerifyWhatsappOtpResponse(true));
    }

    private Response<VerifyWhatsappOtpResponse> Invalid() =>
        BadRequest<VerifyWhatsappOtpResponse>("Invalid or expired verification code.", ApiErrorCodes.OtpInvalidOrExpired);
}
