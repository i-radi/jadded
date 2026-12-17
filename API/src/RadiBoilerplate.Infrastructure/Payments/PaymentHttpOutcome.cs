using System.Net;
using Polly.CircuitBreaker;
using Polly.Timeout;
using RadiBoilerplate.Application.Payments;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Infrastructure.Payments;

public static class PaymentHttpOutcome
{
    public static bool IsNoResponse(Exception exception, CancellationToken ct) =>
        exception is HttpRequestException or TimeoutRejectedException or BrokenCircuitException
        || (exception is OperationCanceledException && !ct.IsCancellationRequested);

    public static bool IsDefinitiveRefusal(HttpStatusCode status) =>
        (int)status is >= 400 and < 500 && status != HttpStatusCode.RequestTimeout;

    public static CreateCheckoutResult UnknownCheckout(string providerCode, string reference, string errorMessage) =>
        new(false, providerCode, reference, null, null, ApiErrorCodes.PaymentOutcomeUnknown, errorMessage, OutcomeUnknown: true);

    public static RefundPaymentResult UnknownRefund(string providerCode, string errorMessage) =>
        new(false, providerCode, null, ApiErrorCodes.PaymentOutcomeUnknown, errorMessage, OutcomeUnknown: true);

    public static CreatePayoutResult UnknownPayout(string providerCode, string errorMessage) =>
        new(false, providerCode, null, ApiErrorCodes.PaymentOutcomeUnknown, errorMessage, OutcomeUnknown: true);
}
