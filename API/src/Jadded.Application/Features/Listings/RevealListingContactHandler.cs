using System.Text;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Blocks;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Listings;

public sealed record RevealListingContactRequest(Guid ListingId, string? Channel)
    : IRequest<Response<ListingContactDto>>, ITransactionalRequest;

/// <summary>
/// Reveals the seller's phone / WhatsApp link to a signed-in buyer and counts the click (STORY-024).
/// The endpoint is anonymous-reachable on purpose so guests get 401 CONTACT_AUTH_REQUIRED rather than the
/// generic UNAUTHORIZED.
/// </summary>
public sealed class RevealListingContactHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IPersistenceOperations persistence,
    IOptions<PublicWebOptions> publicWeb,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RevealListingContactRequest, Response<ListingContactDto>>
{
    public const string WhatsAppGreeting = "مرحباً، شفت إعلانك على جَدِّد: ";

    public async Task<Response<ListingContactDto>> Handle(
        RevealListingContactRequest request,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (!currentUser.IsAuthenticated)
        {
            return Unauthorized<ListingContactDto>(
                "Sign in to contact the seller.",
                ApiErrorCodes.ContactAuthRequired);
        }

        if (!ContactChannels.IsValid(request.Channel))
        {
            return UnprocessableEntity<ListingContactDto>(
                "Channel must be one of: phone, whatsapp.",
                ApiErrorCodes.ValidationError);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var listing = await PublicListingQueries.Visible(db, now)
            .Where(l => l.Id == request.ListingId)
            .Select(l => new { l.Id, l.SellerId, l.Title })
            .FirstOrDefaultAsync(cancellationToken);

        if (listing is null)
        {
            return NotFound<ListingContactDto>("Listing not found.", ApiErrorCodes.ListingNotFound);
        }

        // Checked before the phone is read, so a refused caller learns nothing and no click is counted.
        if (await db.HasBlockedAsync(listing.SellerId, currentUser.Id, cancellationToken))
        {
            return Forbidden<ListingContactDto>(
                "Contact is not available for this listing.",
                ApiErrorCodes.UserBlocked);
        }

        if (await db.HasBlockedAsync(currentUser.Id, listing.SellerId, cancellationToken))
        {
            return Conflict<ListingContactDto>("You blocked this seller.", ApiErrorCodes.SellerBlockedByYou);
        }

        var sellerPhone = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == listing.SellerId)
            .Select(u => u.PhoneNumber)
            .FirstOrDefaultAsync(cancellationToken);

        if (string.IsNullOrWhiteSpace(sellerPhone))
        {
            return Conflict<ListingContactDto>(
                "The seller has no contact number on file.",
                ApiErrorCodes.SellerContactUnavailable);
        }

        var phoneNumber = EgyptianPhoneHelper.Normalize(sellerPhone);
        var waDigits = DigitsOnly(phoneNumber);
        if (waDigits.Length == 0)
        {
            return Conflict<ListingContactDto>(
                "The seller has no contact number on file.",
                ApiErrorCodes.SellerContactUnavailable);
        }

        var isWhatsApp = string.Equals(request.Channel, ContactChannels.WhatsApp, StringComparison.Ordinal);
        if (listing.SellerId != currentUser.Id)
        {
            await PublicListingQueries.IncrementCounterAsync(
                db,
                persistence,
                listing.Id,
                isWhatsApp ? ListingCounter.WhatsAppClick : ListingCounter.PhoneClick,
                cancellationToken);
        }

        // The KPIs count buyers only: the owner and admin (including smoke test) traffic is left out.
        if (listing.SellerId != currentUser.Id && currentUser.Role != UserRoles.Admin)
        {
            db.ListingContactReveals.Add(new ListingContactReveal
            {
                ListingId = listing.Id,
                UserId = currentUser.Id,
                Channel = isWhatsApp ? ContactChannels.WhatsApp : ContactChannels.Phone,
                CreatedAt = now,
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        var message = $"{WhatsAppGreeting}{listing.Title}\n{publicWeb.Value.ListingUrl(listing.Id)}";
        var whatsAppUrl = $"https://wa.me/{waDigits}?text={Uri.EscapeDataString(message)}";

        return Success(new ListingContactDto(
            isWhatsApp ? ContactChannels.WhatsApp : ContactChannels.Phone,
            phoneNumber,
            whatsAppUrl));
    }

    private static string DigitsOnly(string value)
    {
        var builder = new StringBuilder(value.Length);
        foreach (var c in value)
        {
            if (c is >= '0' and <= '9')
            {
                builder.Append(c);
            }
        }

        return builder.ToString();
    }
}
