using System.Globalization;
using System.Net.Mime;
using System.Text.Json;
using Microsoft.Extensions.Options;
using RadiBoilerplate.Application.Integrations;
using RadiBoilerplate.Infrastructure.Http;

namespace RadiBoilerplate.Infrastructure.Ai;

internal sealed class OpenRouterClient(
    IOpenRouterRefitApi api,
    IOptions<AiOptionsSettings> options) : IAiClient
{
    public Task<AiResult> ChatAsync(string model, IReadOnlyList<AiChatMessage> messages, AiChatOptions opts, CancellationToken ct = default)
    {
        var chosenModel = string.IsNullOrWhiteSpace(model) ? options.Value.DefaultModel : model;
        var body = new Dictionary<string, object?>
        {
            ["model"] = chosenModel,
            ["messages"] = messages.Select(m => new { role = m.Role, content = m.Content }).ToArray(),
            ["temperature"] = opts.Temperature,
            ["max_tokens"] = opts.MaxTokens,
        };
        if (opts.Online)
        {
            body["plugins"] = new[] { new { id = "web" } };
        }

        return SendAsync(chosenModel, body, TimeSpan.FromSeconds(Math.Max(5, options.Value.TimeoutSeconds)), ct);
    }

    public Task<AiResult> ChatWithFilesAsync(string model, string prompt, IReadOnlyList<AiFile> files, CancellationToken ct = default)
    {
        var chosenModel = string.IsNullOrWhiteSpace(model) ? options.Value.VisionModel : model;
        var parts = new List<object> { new { type = "text", text = prompt } };
        foreach (var file in files)
        {
            var dataUrl = $"data:{file.ContentType};base64,{Convert.ToBase64String(file.Bytes)}";
            parts.Add(string.Equals(file.ContentType, MediaTypeNames.Application.Pdf, StringComparison.OrdinalIgnoreCase)
                ? new { type = "file", file = new { filename = file.FileName, file_data = dataUrl } }
                : new { type = "image_url", image_url = new { url = dataUrl } });
        }

        var body = new Dictionary<string, object?>
        {
            ["model"] = chosenModel,
            ["messages"] = new[] { new { role = "user", content = (object)parts } },
        };

        return SendAsync(chosenModel, body, TimeSpan.FromSeconds(Math.Max(10, options.Value.DocumentTimeoutSeconds)), ct);
    }

    private async Task<AiResult> SendAsync(string model, Dictionary<string, object?> body, TimeSpan timeout, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.Value.OpenRouterApiKey))
        {
            return new AiResult(false, null, model, "Ai:OpenRouterApiKey is not configured.");
        }

        using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct);
        linked.CancelAfter(timeout);

        try
        {
            using var response = await api.ChatCompletionsAsync($"Bearer {options.Value.OpenRouterApiKey}", body, linked.Token);
            var raw = await response.Content.ReadAsStringAsync(linked.Token);
            if (!response.IsSuccessStatusCode)
            {
                return new AiResult(false, null, model, $"OpenRouter returned {(int)response.StatusCode}");
            }

            using var doc = JsonDocument.Parse(raw);
            var content = doc.RootElement
                .GetProperty("choices")[0]
                .GetProperty("message")
                .GetProperty("content")
                .GetString();
            return new AiResult(true, content, model, null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return new AiResult(false, null, model, ex.Message);
        }
    }
}

public sealed class FrankfurterExchangeRateProvider(IFrankfurterRefitApi api) : IExchangeRateProvider
{
    public const string Name = "Frankfurter";
    public string SourceName => Name;

    public async Task<IReadOnlyList<ExchangeRateQuote>> GetLatestRatesAsync(
        string baseCurrency,
        IReadOnlyCollection<string> targetCurrencies,
        CancellationToken ct = default)
    {
        using var response = await api.GetRatesAsync(baseCurrency, string.Join(',', targetCurrencies), ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException($"Frankfurter answered {(int)response.StatusCode} for base {baseCurrency}.");
        }

        return Parse(baseCurrency, body);
    }

    public static IReadOnlyList<ExchangeRateQuote> Parse(string baseCurrency, string json)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Array)
        {
            throw new InvalidOperationException("Unexpected Frankfurter exchange-rate JSON shape.");
        }

        var quotes = new List<ExchangeRateQuote>(root.GetArrayLength());
        foreach (var item in root.EnumerateArray())
        {
            var date = DateOnly.Parse(item.GetProperty("date").GetString()!, CultureInfo.InvariantCulture);
            var baseCurr = item.GetProperty("base").GetString() ?? baseCurrency;
            var quoteCurr = item.GetProperty("quote").GetString()!;
            var rate = item.GetProperty("rate").GetDecimal();
            quotes.Add(new ExchangeRateQuote(date, baseCurr, quoteCurr, rate));
        }

        return quotes;
    }
}
