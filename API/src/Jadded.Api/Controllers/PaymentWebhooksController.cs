using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.Subscriptions;

namespace Jadded.Api.Controllers;

/// <summary>
/// Payment provider callbacks. Anonymous by design: the provider's signature is the only credential,
/// so no user token, ban state or idempotency key is involved.
/// </summary>
[Route("api/webhooks/payments")]
[AllowAnonymous]
public sealed class PaymentWebhooksController : AppControllerBase
{
    [HttpPost("{provider}")]
    [Consumes("application/json", "text/plain", "application/x-www-form-urlencoded")]
    [ProducesResponseType<ApiResponse<PaymentWebhookAck>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Receive(string provider, CancellationToken ct)
    {
        // The signature covers the exact bytes sent, so the body is read raw and never model-bound.
        string rawBody;
        using (var reader = new StreamReader(Request.Body, Encoding.UTF8, detectEncodingFromByteOrderMarks: false, leaveOpen: true))
        {
            rawBody = await reader.ReadToEndAsync(ct);
        }

        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var header in Request.Headers)
        {
            headers[header.Key] = header.Value.ToString();
        }

        var query = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var pair in Request.Query)
        {
            query[pair.Key] = pair.Value.ToString();
        }

        return NewResult(await Mediator.Send(new ProcessPaymentWebhookRequest(provider, rawBody, headers, query), ct));
    }
}
