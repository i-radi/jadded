using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Payments;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record ManualPaymentSettings(
    string InstaPayAddress,
    string InstaPayBeneficiary,
    string VodafoneCashNumber,
    string ReviewSlaTextAr,
    string ReviewSlaTextEn)
{
    public bool Accepts(string method) => method switch
    {
        SubscriptionPaymentMethods.InstaPay => !string.IsNullOrWhiteSpace(InstaPayAddress),
        SubscriptionPaymentMethods.VodafoneCash => !string.IsNullOrWhiteSpace(VodafoneCashNumber),
        _ => false,
    };
}

/// <summary>Which ways of paying are usable right now, from configuration and Admin settings.</summary>
public sealed class PaymentOptionsReader(
    IAppSettingsStore settings,
    IOptions<PaymentProviderOptions> providerOptions,
    IOptions<TestToolsOptions> testTools)
{
    /// <summary>The stub stands in for an unconfigured provider only where test tools are allowed.</summary>
    public bool StubAllowed => providerOptions.Value.UseStubWhenUnconfigured && testTools.Value.Enabled;

    public bool IsProviderConfigured(string provider) => provider switch
    {
        SubscriptionPaymentMethods.Paymob => providerOptions.Value.PaymobEg.IsConfigured,
        SubscriptionPaymentMethods.Kashier => providerOptions.Value.KashierEg.IsConfigured,
        _ => false,
    };

    /// <summary>The resolver key of a provider, or null when checkout cannot use it.</summary>
    public string? ResolverKeyFor(string provider)
    {
        var key = ResolverKey(provider);
        if (key is null)
        {
            return null;
        }

        return IsProviderConfigured(provider) || (StubAllowed && provider == SubscriptionPaymentMethods.Paymob)
            ? key
            : null;
    }

    public static string? ResolverKey(string provider) => provider switch
    {
        SubscriptionPaymentMethods.Paymob => "paymob_eg",
        SubscriptionPaymentMethods.Kashier => "kashier_eg",
        _ => null,
    };

    public static string? NormalizeProvider(string? provider) =>
        SubscriptionPaymentMethods.Online.FirstOrDefault(
            p => string.Equals(p, provider?.Trim(), StringComparison.OrdinalIgnoreCase));

    public IReadOnlyList<string> OnlineProviders()
    {
        var providers = new List<string>(2);
        if (ResolverKeyFor(SubscriptionPaymentMethods.Paymob) is not null)
        {
            providers.Add(SubscriptionPaymentMethods.Paymob);
        }

        if (ResolverKeyFor(SubscriptionPaymentMethods.Kashier) is not null)
        {
            providers.Add(SubscriptionPaymentMethods.Kashier);
        }

        return providers;
    }

    public async Task<ManualPaymentSettings> GetManualSettingsAsync(CancellationToken ct) =>
        new(
            (await settings.GetStringAsync(SubscriptionSettingKeys.InstaPayAddress, string.Empty, ct)).Trim(),
            (await settings.GetStringAsync(SubscriptionSettingKeys.InstaPayBeneficiary, string.Empty, ct)).Trim(),
            (await settings.GetStringAsync(SubscriptionSettingKeys.VodafoneCashNumber, string.Empty, ct)).Trim(),
            await settings.GetStringAsync(SubscriptionSettingKeys.ManualReviewSlaTextAr, SubscriptionSettingKeys.DefaultManualReviewSlaTextAr, ct),
            await settings.GetStringAsync(SubscriptionSettingKeys.ManualReviewSlaTextEn, SubscriptionSettingKeys.DefaultManualReviewSlaTextEn, ct));
}
