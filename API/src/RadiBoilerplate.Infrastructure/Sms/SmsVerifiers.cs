using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Application.Integrations;
using RadiBoilerplate.Infrastructure.Http;

namespace RadiBoilerplate.Infrastructure.Sms;

internal sealed class StaticSmsVerifier(IOptions<SmsOptions> options) : ISmsVerifier
{
    public const string DefaultCode = "123456";

    public Task StartAsync(string phone, string? locale = null, string? channel = null, CancellationToken ct = default) =>
        Task.CompletedTask;

    public Task<bool> CheckAsync(string phone, string code, CancellationToken ct = default)
    {
        var expected = string.IsNullOrWhiteSpace(options.Value.StaticCode) ? DefaultCode : options.Value.StaticCode;
        return Task.FromResult(string.Equals(code, expected, StringComparison.Ordinal));
    }
}

internal sealed class TwilioVerifySmsVerifier(
    ITwilioVerifyRefitApi api,
    IOptions<SmsOptions> options) : ISmsVerifier
{
    public async Task StartAsync(string phone, string? locale = null, string? channel = null, CancellationToken ct = default)
    {
        var form = new Dictionary<string, string>
        {
            ["To"] = phone,
            ["Channel"] = string.Equals(channel, "call", StringComparison.OrdinalIgnoreCase) ? "call" : "sms",
        };
        if (!string.IsNullOrWhiteSpace(locale))
        {
            form["Locale"] = locale.StartsWith("en", StringComparison.OrdinalIgnoreCase) ? "en" : "ar";
        }

        using var response = await PostAsync("Verifications", form, ct);
        response.EnsureSuccessStatusCode();
    }

    public async Task<bool> CheckAsync(string phone, string code, CancellationToken ct = default)
    {
        using var response = await PostAsync("VerificationCheck", new Dictionary<string, string>
        {
            ["To"] = phone,
            ["Code"] = code,
        }, ct);

        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return false;
        }

        response.EnsureSuccessStatusCode();
        using var doc = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
        return doc.RootElement.TryGetProperty("status", out var status) && status.GetString() == "approved";
    }

    private Task<HttpResponseMessage> PostAsync(string actionPath, Dictionary<string, string> form, CancellationToken ct)
    {
        var settings = options.Value;
        var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{settings.TwilioAccountSid}:{settings.TwilioAuthToken}"));
        return api.PostVerificationAsync(settings.TwilioVerifyServiceSid, actionPath, $"Basic {basic}", form, ct);
    }
}

internal sealed partial class SwitchingSmsVerifier(
    IServiceScopeFactory scopes,
    IOptions<SmsOptions> options,
    IOptions<TestToolsOptions> testTools,
    StaticSmsVerifier staticVerifier,
    ILogger<SwitchingSmsVerifier> logger) : ISmsVerifier
{
    private const string TwilioFlagKey = "sms_twilio_enabled";

    public async Task StartAsync(string phone, string? locale = null, string? channel = null, CancellationToken ct = default)
    {
        if (!await IsTwilioEnabledAsync(ct))
        {
            return;
        }

        try
        {
            await using var scope = scopes.CreateAsyncScope();
            var twilio = scope.ServiceProvider.GetRequiredService<TwilioVerifySmsVerifier>();
            await twilio.StartAsync(phone, locale, channel, ct);
        }
        catch (HttpRequestException ex)
        {
            LogSendFailed(logger, ex);
        }
    }

    public async Task<bool> CheckAsync(string phone, string code, CancellationToken ct = default)
    {
        if (testTools.Value.Enabled && await staticVerifier.CheckAsync(phone, code, ct))
        {
            return true;
        }

        if (!await IsTwilioEnabledAsync(ct))
        {
            return false;
        }

        await using var scope = scopes.CreateAsyncScope();
        var twilio = scope.ServiceProvider.GetRequiredService<TwilioVerifySmsVerifier>();
        return await twilio.CheckAsync(phone, code, ct);
    }

    private async Task<bool> IsTwilioEnabledAsync(CancellationToken ct)
    {
        if (!options.Value.TwilioConfigured)
        {
            return false;
        }

        var settingsStore = scopes.CreateScope().ServiceProvider.GetRequiredService<IAppSettingsStore>();
        var flag = await settingsStore.GetAsync<bool?>(TwilioFlagKey, ct);
        return flag ?? true;
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Twilio failed to dispatch verification SMS")]
    private static partial void LogSendFailed(ILogger logger, Exception ex);
}
