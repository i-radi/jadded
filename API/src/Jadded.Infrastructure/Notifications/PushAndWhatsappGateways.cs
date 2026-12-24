using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using Jadded.Application.Integrations;
using Jadded.Infrastructure.Http;

namespace Jadded.Infrastructure.Notifications;

internal sealed class ExpoPushSender(
    IExpoPushRefitApi api,
    IOptions<PushOptions> options) : IPushSender
{
    private const int MaxPerRequest = 100;

    public async Task<IReadOnlyCollection<string>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(messages);
        var invalidTokens = new List<string>();
        if (messages.Count == 0)
        {
            return invalidTokens;
        }

        var expoUri = new Uri(options.Value.ExpoUrl);
        var path = expoUri.AbsolutePath.TrimStart('/');

        foreach (var chunk in messages.Chunk(MaxPerRequest))
        {
            var body = chunk.Select(m => new { to = m.Token, title = m.Title, body = m.Body, sound = "default", data = m.Data });
            using var response = await api.SendPushBatchAsync(path, body, ct);
            response.EnsureSuccessStatusCode();

            var result = await response.Content.ReadFromJsonAsync<ExpoPushResponse>(ct);
            for (var i = 0; i < chunk.Length && result?.Data is { } tickets && i < tickets.Count; i++)
            {
                if (tickets[i].Status == "error" && tickets[i].Details?.Error == "DeviceNotRegistered")
                {
                    invalidTokens.Add(chunk[i].Token);
                }
            }
        }

        return invalidTokens;
    }

    private sealed class ExpoPushResponse
    {
        [JsonPropertyName("data")]
        public List<ExpoPushTicket>? Data { get; init; }
    }

    private sealed class ExpoPushTicket
    {
        [JsonPropertyName("status")]
        public string? Status { get; init; }

        [JsonPropertyName("details")]
        public ExpoPushTicketDetails? Details { get; init; }
    }

    private sealed class ExpoPushTicketDetails
    {
        [JsonPropertyName("error")]
        public string? Error { get; init; }
    }
}

internal sealed class MetaWhatsappGateway(
    IMetaWhatsappRefitApi api,
    IOptions<WhatsappOptions> options) : IWhatsappGateway
{
    public Task<WhatsappSendResult> SendTextAsync(WhatsappAccount account, string recipientPhone, string text, CancellationToken ct = default) =>
        SendAsync(
            account,
            new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to = recipientPhone,
                type = "text",
                text = new { preview_url = false, body = text },
            },
            ct);

    // Meta's authentication templates take the code twice: once for the body and once for the
    // copy-code button, which the send API addresses as a "url" button at index "0".
    public Task<WhatsappSendResult> SendAuthenticationTemplateAsync(
        WhatsappAccount account,
        string recipientPhone,
        string templateName,
        string languageCode,
        string code,
        CancellationToken ct = default)
    {
        var codeParameter = new[] { new { type = "text", text = code } };
        return SendAsync(
            account,
            new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to = recipientPhone,
                type = "template",
                template = new
                {
                    name = templateName,
                    language = new { code = languageCode },
                    components = new object[]
                    {
                        new { type = "body", parameters = codeParameter },
                        new { type = "button", sub_type = "url", index = "0", parameters = codeParameter },
                    },
                },
            },
            ct);
    }

    private async Task<WhatsappSendResult> SendAsync(WhatsappAccount account, object payload, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(account);

        try
        {
            using var response = await api.SendMessageAsync(
                options.Value.ApiVersion,
                account.PhoneNumberId,
                $"Bearer {account.AccessToken}",
                payload,
                ct);

            using var json = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var root = json.RootElement;

            if (!response.IsSuccessStatusCode || root.TryGetProperty("error", out _))
            {
                var errMsg = root.TryGetProperty("error", out var er) && er.TryGetProperty("message", out var msg)
                    ? msg.GetString()
                    : null;
                return new WhatsappSendResult(false, Error: errMsg ?? $"HTTP {(int)response.StatusCode}");
            }

            var messageId = root.TryGetProperty("messages", out var msgs)
                            && msgs.GetArrayLength() > 0
                            && msgs[0].TryGetProperty("id", out var idEl)
                ? idEl.GetString()
                : null;
            return new WhatsappSendResult(true, MessageId: messageId);
        }
        catch (HttpRequestException ex)
        {
            return new WhatsappSendResult(false, Error: ex.Message);
        }
    }
}
