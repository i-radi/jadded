using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Payments;
using Jadded.Domain.Commons;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record ProcessPaymentWebhookRequest(
    string Provider,
    string RawBody,
    IReadOnlyDictionary<string, string> Headers,
    IReadOnlyDictionary<string, string> Query) : IRequest<Response<PaymentWebhookAck>>;

/// <summary>
/// Verifies a provider callback and activates the subscription named by its merchant reference.
/// Everything with a valid signature is acknowledged with 200 so the provider stops retrying;
/// only an invalid signature is refused.
/// </summary>
public sealed partial class ProcessPaymentWebhookHandler(
    IApplicationDBContext db,
    PaymentOptionsReader paymentOptions,
    IPaymentProviderResolver providers,
    ISubscriptionActivator activator,
    ILogger<ProcessPaymentWebhookHandler> logger)
    : ResponseHandler, IRequestHandler<ProcessPaymentWebhookRequest, Response<PaymentWebhookAck>>
{
    private static readonly HashSet<string> PaidStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "paid",
        "success",
        "succeeded",
        "captured",
    };

    public async Task<Response<PaymentWebhookAck>> Handle(ProcessPaymentWebhookRequest request, CancellationToken cancellationToken)
    {
        var provider = PaymentOptionsReader.NormalizeProvider(request.Provider);
        if (provider is null)
        {
            return NotFound<PaymentWebhookAck>("Unknown payment provider.");
        }

        var resolverKey = paymentOptions.ResolverKeyFor(provider);
        var verification = resolverKey is null
            ? null
            : providers.Resolve(resolverKey).VerifyWebhook(request.RawBody, request.Headers, request.Query);

        if (verification is not { IsValid: true })
        {
            LogInvalidSignature(logger, provider);
            return Unauthorized<PaymentWebhookAck>("Webhook signature is invalid.", ApiErrorCodes.WebhookSignatureInvalid);
        }

        var ack = Success(new PaymentWebhookAck(true));

        if (verification.Status is null || !PaidStatuses.Contains(verification.Status.Trim()))
        {
            LogIgnored(logger, provider, verification.MerchantReference, "the status is not a successful payment");
            return ack;
        }

        if (!Guid.TryParse(verification.MerchantReference, out var subscriptionId))
        {
            LogIgnored(logger, provider, verification.MerchantReference, "merchant reference is not a subscription id");
            return ack;
        }

        var subscription = await db.UserSubscriptions
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == subscriptionId, cancellationToken);
        if (subscription is null || !string.Equals(subscription.PaymentMethod, provider, StringComparison.Ordinal))
        {
            LogIgnored(logger, provider, verification.MerchantReference, "no subscription of this provider matches the reference");
            return ack;
        }

        if (subscription.ActivatedAt is not null || subscription.Status == SubscriptionStatuses.Active)
        {
            // Providers deliver the same event more than once.
            return ack;
        }

        if (verification.Amount is not { } paid
            || paid < subscription.AmountEgp
            || (verification.Currency is { Length: > 0 } currency
                && !string.Equals(currency.Trim(), CreateSubscriptionCheckoutHandler.Currency, StringComparison.OrdinalIgnoreCase)))
        {
            LogAmountMismatch(logger, provider, subscription.Id, verification.Amount, verification.Currency, subscription.AmountEgp);
            return ack;
        }

        var transactionId = string.IsNullOrWhiteSpace(verification.ProviderTransactionId)
            ? null
            : verification.ProviderTransactionId.Trim();
        if (transactionId is not null
            && await db.UserSubscriptions.AsNoTracking().AnyAsync(
                s => s.ExternalTransactionId == transactionId && s.Id != subscription.Id,
                cancellationToken))
        {
            LogIgnored(logger, provider, verification.MerchantReference, "the transaction already paid for another subscription");
            return ack;
        }

        // A subscription the user abandoned for a newer checkout is still honoured when its payment lands.
        await activator.ActivateAsync(subscription.Id, transactionId, Guid.Empty, cancellationToken);
        return ack;
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Rejected {Provider} payment webhook: invalid signature or provider not configured")]
    private static partial void LogInvalidSignature(ILogger logger, string provider);

    [LoggerMessage(Level = LogLevel.Information, Message = "Ignored {Provider} payment webhook for reference {Reference}: {Reason}")]
    private static partial void LogIgnored(ILogger logger, string provider, string? reference, string reason);

    [LoggerMessage(Level = LogLevel.Error, Message = "{Provider} webhook for SubscriptionId={SubscriptionId} not activated: paid {PaidAmount} {PaidCurrency}, expected {ExpectedAmount} EGP")]
    private static partial void LogAmountMismatch(ILogger logger, string provider, Guid subscriptionId, decimal? paidAmount, string? paidCurrency, decimal expectedAmount);
}
