using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Application.Integrations;
using RadiBoilerplate.Infrastructure.Ai;
using RadiBoilerplate.Infrastructure.Sms;
using RadiBoilerplate.Persistence.Context;
using RadiBoilerplate.Persistence.Settings;

namespace RadiBoilerplate.Tests.Unit.Integrations;

public sealed class IntegrationsUnitTests
{
    [Fact]
    public void FrankfurterExchangeRateProvider_ParsesV2ArrayResponse()
    {
        var json = """
        [
          {"date":"2026-06-15","base":"USD","quote":"EGP","rate":48.25},
          {"date":"2026-06-15","base":"USD","quote":"SAR","rate":3.75}
        ]
        """;

        var quotes = FrankfurterExchangeRateProvider.Parse("USD", json);

        Assert.Equal(2, quotes.Count);
        Assert.Equal("EGP", quotes[0].QuoteCurrency);
        Assert.Equal(48.25m, quotes[0].Rate);
        Assert.Equal("SAR", quotes[1].QuoteCurrency);
        Assert.Equal(3.75m, quotes[1].Rate);
    }

    [Fact]
    public async Task StaticSmsVerifier_AcceptsConfiguredCode()
    {
        var verifier = new StaticSmsVerifier(Options.Create(new SmsOptions { StaticCode = "654321" }));
        Assert.True(await verifier.CheckAsync("+201000000000", "654321"));
        Assert.False(await verifier.CheckAsync("+201000000000", "123456"));
    }

    [Fact]
    public async Task AppSettingsStore_SetsAndReadsTypedFlagsWithCaching()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var dbName = $"settings-{Guid.NewGuid():N}";
        var services = new ServiceCollection();
        services.AddDbContext<ApplicationDBContext>(opts => opts.UseInMemoryDatabase(dbName));
        services.AddScoped<IApplicationDBContext>(sp => sp.GetRequiredService<ApplicationDBContext>());
        await using var provider = services.BuildServiceProvider();

        using var cache = new MemoryCache(new MemoryCacheOptions());
        var store = new AppSettingsStore(provider.GetRequiredService<IServiceScopeFactory>(), cache, clock);

        Assert.Null(await store.GetAsync<bool?>("sms_twilio_enabled"));

        await store.SetAsync("sms_twilio_enabled", true);
        Assert.True(await store.GetAsync<bool?>("sms_twilio_enabled"));

        await store.SetAsync("sms_twilio_enabled", false);
        Assert.False(await store.GetAsync<bool?>("sms_twilio_enabled"));
    }
}
