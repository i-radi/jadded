using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Auth;

public sealed record SendWhatsappOtpRequest : IRequest<Response<SendWhatsappOtpResponse>>;

public sealed record SendWhatsappOtpResponse(int ExpiresInSeconds, int ResendAfterSeconds);

public sealed class SendWhatsappOtpHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    WhatsappOtpService otpService,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<SendWhatsappOtpRequest, Response<SendWhatsappOtpResponse>>
{
    public async Task<Response<SendWhatsappOtpResponse>> Handle(SendWhatsappOtpRequest request, CancellationToken cancellationToken)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<SendWhatsappOtpResponse>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var phoneError = UserProfileGuards.RequirePhone<SendWhatsappOtpResponse>(this, user);
        if (phoneError is not null)
        {
            return phoneError;
        }

        if (user.IsPhoneVerified)
        {
            return Conflict<SendWhatsappOtpResponse>("This phone number is already verified.", ApiErrorCodes.PhoneAlreadyVerified);
        }

        var retryAfter = await otpService.GetRateLimitRetryAfterAsync(user.Id, cancellationToken);
        if (retryAfter.HasValue)
        {
            return TooManyRequests<SendWhatsappOtpResponse>(
                "Please wait before requesting another verification code.",
                ApiErrorCodes.OtpRateLimited,
                retryAfter);
        }

        if (!otpService.CanDeliver)
        {
            return Unavailable();
        }

        var phone = user.PhoneNumber!;
        var (entity, code) = await otpService.PrepareOtpAsync(user, phone, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        var delivery = await otpService.DeliverAsync(user.Id, phone, code, cancellationToken);
        if (delivery == WhatsappOtpDelivery.Unavailable)
        {
            // Nothing reached the user: withdraw the code so it does not start the resend cooldown.
            var now = timeProvider.GetUtcNow().UtcDateTime;
            entity.ConsumedAt = now;
            entity.IsDeleted = true;
            entity.DeletedAt = now;
            entity.UpdatedAt = now;
            await db.SaveChangesAsync(cancellationToken);
            return Unavailable();
        }

        return Success(new SendWhatsappOtpResponse(WhatsappOtpService.ExpiresInSeconds, WhatsappOtpService.CooldownSeconds));
    }

    private Response<SendWhatsappOtpResponse> Unavailable() =>
        ServiceUnavailable<SendWhatsappOtpResponse>(
            "WhatsApp verification is not available right now. Please try again later.",
            ApiErrorCodes.WhatsappOtpUnavailable);
}
