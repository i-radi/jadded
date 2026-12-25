using System.Net;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Payments;
using Jadded.Domain.Commons;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record CreateSubscriptionCheckoutRequest(string? PlanCode, string? Provider)
    : IRequest<Response<SubscriptionCheckoutResponse>>;

public sealed partial class CreateSubscriptionCheckoutHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    PaymentOptionsReader paymentOptions,
    IPaymentProviderResolver providers,
    IOptions<PublicWebOptions> publicWeb,
    TimeProvider timeProvider,
    IAppSettingsStore settings,
    ILogger<CreateSubscriptionCheckoutHandler> logger)
    : ResponseHandler, IRequestHandler<CreateSubscriptionCheckoutRequest, Response<SubscriptionCheckoutResponse>>
{
    public const string Currency = "EGP";

    public async Task<Response<SubscriptionCheckoutResponse>> Handle(
        CreateSubscriptionCheckoutRequest request,
        CancellationToken cancellationToken)
    {
        if (await PaidPlansGuard.RequireEnabledAsync<SubscriptionCheckoutResponse>(this, settings, cancellationToken) is { } disabled)
        {
            return disabled;
        }

        var provider = PaymentOptionsReader.NormalizeProvider(request.Provider);
        if (provider is null)
        {
            return UnprocessableEntity<SubscriptionCheckoutResponse>(
                "Provider must be Paymob or Kashier.",
                ApiErrorCodes.ValidationError);
        }

        var (plan, planError) = await SubscriptionPurchaseRules.FindPurchasablePlanAsync<SubscriptionCheckoutResponse>(
            db,
            this,
            request.PlanCode,
            cancellationToken);
        if (planError is not null || plan is null)
        {
            return planError!;
        }

        var resolverKey = paymentOptions.ResolverKeyFor(provider);
        if (resolverKey is null)
        {
            return ServiceUnavailable<SubscriptionCheckoutResponse>(
                $"{provider} payments are not available right now.",
                ApiErrorCodes.PaymentProviderUnavailable);
        }

        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<SubscriptionCheckoutResponse>("User not found.", ApiErrorCodes.UserNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        // A newer checkout replaces the user's abandoned online attempts.
        var stale = await db.UserSubscriptions
            .Where(s => s.UserId == user.Id
                        && s.Status == SubscriptionStatuses.PendingPayment
                        && (s.PaymentMethod == SubscriptionPaymentMethods.Paymob || s.PaymentMethod == SubscriptionPaymentMethods.Kashier))
            .ToListAsync(cancellationToken);
        foreach (var old in stale)
        {
            old.Status = SubscriptionStatuses.Cancelled;
            old.UpdatedAt = now;
        }

        var subscription = new UserSubscription
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            PlanId = plan.Id,
            Status = SubscriptionStatuses.PendingPayment,
            StartsAt = now,
            EndsAt = now.AddDays(SubscriptionRules.CycleDays),
            PaymentMethod = provider,
            AmountEgp = plan.MonthlyPriceEgp,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.UserSubscriptions.Add(subscription);
        await db.SaveChangesAsync(cancellationToken);

        var baseUrl = string.IsNullOrWhiteSpace(publicWeb.Value.BaseUrl) ? PublicWebOptions.DefaultBaseUrl : publicWeb.Value.BaseUrl.Trim();
        var callbackUrl = $"{baseUrl.TrimEnd('/')}/subscription/callback?subscriptionId={subscription.Id}";

        CreateCheckoutResult result;
        try
        {
            result = await providers.Resolve(resolverKey).CreateCheckoutAsync(
                new CreateCheckoutRequest(
                    subscription.Id.ToString(),
                    subscription.AmountEgp,
                    Currency,
                    user.Email,
                    user.FullName,
                    user.PhoneNumber,
                    callbackUrl),
                cancellationToken);
        }
        catch (Exception ex) when (ex is InvalidOperationException or HttpRequestException)
        {
            LogCheckoutFailed(logger, ex, provider, subscription.Id, ex.Message);
            result = new CreateCheckoutResult(false, provider, subscription.Id.ToString(), null, null, ApiErrorCodes.PaymentFailed, ex.Message);
        }

        if (!result.Succeeded || string.IsNullOrWhiteSpace(result.CheckoutUrl))
        {
            if (result.Succeeded)
            {
                LogCheckoutFailed(logger, null, provider, subscription.Id, "The provider returned no checkout URL.");
            }
            else if (result.ErrorMessage is not null)
            {
                LogCheckoutFailed(logger, null, provider, subscription.Id, result.ErrorMessage);
            }

            subscription.Status = SubscriptionStatuses.Cancelled;
            subscription.UpdatedAt = timeProvider.GetUtcNow().UtcDateTime;
            await db.SaveChangesAsync(cancellationToken);

            return new Response<SubscriptionCheckoutResponse>
            {
                StatusCode = HttpStatusCode.BadGateway,
                Succeeded = false,
                ErrorCode = ApiErrorCodes.PaymentFailed,
                Message = "The payment provider could not start the checkout. Please try again.",
            };
        }

        return Success(new SubscriptionCheckoutResponse(subscription.Id, provider, result.CheckoutUrl));
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Checkout with {Provider} failed for SubscriptionId={SubscriptionId}: {Reason}")]
    private static partial void LogCheckoutFailed(ILogger logger, Exception? ex, string provider, Guid subscriptionId, string reason);
}
