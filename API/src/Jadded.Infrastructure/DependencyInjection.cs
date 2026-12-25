using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Refit;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Documents;
using Jadded.Application.Files;
using Jadded.Application.Integrations;
using Jadded.Application.Notifications;
using Jadded.Application.Payments;
using Jadded.Infrastructure.Ai;
using Jadded.Infrastructure.Auth;
using Jadded.Infrastructure.Documents;
using Jadded.Infrastructure.Email;
using Jadded.Infrastructure.Files;
using Jadded.Infrastructure.Http;
using Jadded.Infrastructure.Notifications;
using Jadded.Infrastructure.Payments;
using Jadded.Infrastructure.Security;
using Jadded.Infrastructure.Sms;

namespace Jadded.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<ISecretProtector, AesGcmSecretProtector>();
        services.AddSingleton<ITokenService, JwtTokenService>();
        services.AddSingleton<PasswordHasherService>();
        services.AddSingleton<IPasswordHasherService>(sp => sp.GetRequiredService<PasswordHasherService>());
        services.AddSingleton<IPasswordHasherExtended>(sp => sp.GetRequiredService<PasswordHasherService>());
        services.AddTransient<DynamicOriginHandler>();

        AddDocumentsAndStorage(services);
        AddEmailServices(services);
        AddExternalClientsAndGateways(services);
        AddPaymentAdapters(services);

        return services;
    }

    private static void AddDocumentsAndStorage(IServiceCollection services)
    {
        services.AddSingleton<ClosedXmlExcelService>();
        services.AddSingleton<IExcelExporter>(sp => sp.GetRequiredService<ClosedXmlExcelService>());
        services.AddSingleton<IExcelImporter>(sp => sp.GetRequiredService<ClosedXmlExcelService>());
        services.AddSingleton<IPdfDocumentRenderer, QuestPdfDocumentRenderer>();
        services.AddSingleton<Jadded.Application.Files.IImageProcessor, Jadded.Infrastructure.Files.SkiaImageProcessor>();

        services.AddSingleton<IFileStorage>(sp =>
        {
            var options = sp.GetRequiredService<IOptions<FileStorageOptions>>();
            var clock = sp.GetRequiredService<TimeProvider>();
            return options.Value.Provider.Trim().ToLowerInvariant() switch
            {
                "r2" => new R2FileStorage(options, clock),
                "s3" => new S3FileStorage(options, clock),
                _ => new LocalFileStorage(options),
            };
        });

        services.AddSingleton<IPendingUploads>(sp => (IPendingUploads)sp.GetRequiredService<IFileStorage>());
        services.AddSingleton<IPrivateFileMover>(sp =>
            sp.GetRequiredService<IFileStorage>() as IPrivateFileMover ?? new NoPrivateFileMover());
        services.AddHostedService<PrivateStorageStartupCheck>();
    }

    private static void AddEmailServices(IServiceCollection services)
    {
        services.AddRefitClient<IResendRefitApi>()
            .ConfigureHttpClient(c => c.BaseAddress = new Uri("https://api.resend.com"))
            .AddExternalHttpDefaults(enableRetries: true, logBodies: false);

        services.AddTransient<SmtpEmailSender>();
        services.AddTransient<ResendEmailSender>();
        services.AddTransient<LoggingEmailSender>();
        services.AddTransient<NoOpEmailSender>();

        services.AddTransient<IEmailSender>(sp =>
        {
            var emailOpts = sp.GetRequiredService<IOptions<EmailOptions>>().Value;
            var config = sp.GetRequiredService<IConfiguration>();
            var provider = emailOpts.Provider.Trim().ToLowerInvariant();
            var isProd = DeploymentOptions.IsProductionDeployment(config);

            return provider switch
            {
                "smtp" => sp.GetRequiredService<SmtpEmailSender>(),
                "resend" => sp.GetRequiredService<ResendEmailSender>(),
                "log" when !isProd => sp.GetRequiredService<LoggingEmailSender>(),
                _ => sp.GetRequiredService<NoOpEmailSender>(),
            };
        });

        services.AddTransient<ITeamNotifier, EmailTeamNotifier>();
    }

    private static void AddExternalClientsAndGateways(IServiceCollection services)
    {
        services.AddRefitClient<ISampleExternalRefitApi>()
            .ConfigureHttpClient(client => client.BaseAddress = new Uri("https://httpbin.org"))
            .AddExternalHttpDefaults(enableRetries: true, logBodies: true);

        services.AddRefitClient<ITwilioVerifyRefitApi>()
            .ConfigureHttpClient(c => c.BaseAddress = new Uri("https://verify.twilio.com"))
            .AddExternalHttpDefaults(enableRetries: false, logBodies: false);

        services.AddRefitClient<IExpoPushRefitApi>()
            .ConfigureHttpClient((sp, c) =>
            {
                var expoUri = new Uri(sp.GetRequiredService<IOptions<PushOptions>>().Value.ExpoUrl);
                c.BaseAddress = new Uri(expoUri.GetLeftPart(UriPartial.Authority));
            })
            .AddExternalHttpDefaults(enableRetries: true, logBodies: false);

        services.AddRefitClient<IMetaWhatsappRefitApi>()
            .ConfigureHttpClient(c => c.BaseAddress = new Uri("https://graph.facebook.com"))
            .AddExternalHttpDefaults(enableRetries: true, logBodies: false);

        services.AddRefitClient<IOpenRouterRefitApi>()
            .ConfigureHttpClient((sp, c) =>
            {
                var baseUrl = sp.GetRequiredService<IOptions<AiOptionsSettings>>().Value.BaseUrl;
                var uri = new Uri(baseUrl.TrimEnd('/'));
                c.BaseAddress = new Uri(uri.GetLeftPart(UriPartial.Authority));
            })
            .AddExternalHttpDefaults(enableRetries: false, logBodies: false, attemptTimeout: TimeSpan.FromSeconds(90));

        services.AddRefitClient<IFrankfurterRefitApi>()
            .ConfigureHttpClient((sp, c) =>
            {
                var baseUrl = sp.GetRequiredService<IOptions<ExchangeRateOptions>>().Value.BaseUrl;
                c.BaseAddress = new Uri(baseUrl.TrimEnd('/'));
            })
            .AddExternalHttpDefaults(enableRetries: true, logBodies: false);

        services.AddRefitClient<IJwksRefitApi>()
            .ConfigureHttpClient(c => c.BaseAddress = new Uri("https://localhost"))
            .AddHttpMessageHandler<DynamicOriginHandler>()
            .AddExternalHttpDefaults(enableRetries: true, logBodies: false);

        services.AddTransient<StaticSmsVerifier>();
        services.AddTransient<TwilioVerifySmsVerifier>();
        services.AddSingleton<ISmsVerifier, SwitchingSmsVerifier>();
        services.AddTransient<IPushSender, ExpoPushSender>();
        services.AddTransient<IWhatsappGateway, MetaWhatsappGateway>();
        services.AddSingleton<IExternalIdentityVerifier, ExternalIdentityVerifier>();
        services.AddRefitClient<IAppleAuthRefitApi>()
            .ConfigureHttpClient(c => c.BaseAddress = new Uri("https://appleid.apple.com"))
            .AddExternalHttpDefaults(enableRetries: false, logBodies: false);
        services.AddSingleton<IAppleTokenRevoker, AppleTokenRevoker>();
        services.AddTransient<IAiClient, OpenRouterClient>();
        services.AddTransient<IExchangeRateProvider, FrankfurterExchangeRateProvider>();
    }

    private static void AddPaymentAdapters(IServiceCollection services)
    {
        services.AddRefitClient<IPaymobRefitApi>()
            .ConfigureHttpClient((sp, c) =>
            {
                var url = sp.GetRequiredService<IOptions<PaymentProviderOptions>>().Value.PaymobEg.BaseUrl;
                c.BaseAddress = new Uri(string.IsNullOrWhiteSpace(url) ? "https://accept.paymob.com" : url.TrimEnd('/'));
            })
            .AddExternalHttpDefaults(enableRetries: false, logBodies: false);

        services.AddRefitClient<IKashierRefitApi>()
            .ConfigureHttpClient((sp, c) =>
            {
                var url = sp.GetRequiredService<IOptions<PaymentProviderOptions>>().Value.KashierEg.BaseUrl;
                c.BaseAddress = new Uri(string.IsNullOrWhiteSpace(url) ? "https://api.kashier.io" : url.TrimEnd('/'));
            })
            .AddExternalHttpDefaults(enableRetries: false, logBodies: false);

        services.AddRefitClient<IKashierFepRefitApi>()
            .ConfigureHttpClient((sp, c) =>
            {
                var url = sp.GetRequiredService<IOptions<PaymentProviderOptions>>().Value.KashierEg.RefundBaseUrl;
                c.BaseAddress = new Uri(string.IsNullOrWhiteSpace(url) ? "https://fep.kashier.io" : url.TrimEnd('/'));
            })
            .AddExternalHttpDefaults(enableRetries: false, logBodies: false);

        services.AddRefitClient<IMoyasarRefitApi>()
            .ConfigureHttpClient((sp, c) =>
            {
                var url = sp.GetRequiredService<IOptions<PaymentProviderOptions>>().Value.MoyasarKsa.BaseUrl;
                c.BaseAddress = new Uri(string.IsNullOrWhiteSpace(url) ? "https://api.moyasar.com" : url.TrimEnd('/'));
            })
            .AddExternalHttpDefaults(enableRetries: false, logBodies: false);

        services.AddTransient<StubPaymentProviderAdapter>();
        services.AddTransient<StubPayoutProviderAdapter>();
        services.AddTransient<KashierPaymentProviderAdapter>();
        services.AddTransient<MoyasarPaymentProviderAdapter>();

        services.AddTransient<IPaymentProviderResolver>(sp => BuildResolver(sp));
        services.AddTransient<IPayoutProviderResolver>(sp => BuildResolver(sp));
    }

    private static PaymentProviderResolver BuildResolver(IServiceProvider sp)
    {
        var opts = sp.GetRequiredService<IOptions<PaymentProviderOptions>>();
        var testTools = sp.GetRequiredService<IOptions<TestToolsOptions>>();
        var paymobApi = sp.GetRequiredService<IPaymobRefitApi>();

        return new PaymentProviderResolver(
            opts,
            testTools,
            new PaymobPaymentProviderAdapter(paymobApi, opts.Value.PaymobEg, "paymob_eg"),
            new PaymobPaymentProviderAdapter(paymobApi, opts.Value.PaymobKsa, "paymob_ksa"),
            sp.GetRequiredService<KashierPaymentProviderAdapter>(),
            sp.GetRequiredService<MoyasarPaymentProviderAdapter>(),
            sp.GetRequiredService<StubPaymentProviderAdapter>(),
            new PaymobSendPayoutAdapter(paymobApi, opts.Value.PaymobEg, "paymob_eg"),
            new PaymobSendPayoutAdapter(paymobApi, opts.Value.PaymobKsa, "paymob_ksa"),
            sp.GetRequiredService<StubPayoutProviderAdapter>());
    }
}

/// <summary>Local storage has a single root that is never published, so there is nothing to move.</summary>
internal sealed class NoPrivateFileMover : IPrivateFileMover
{
    public Task<PrivateFileMoveResult> MoveToPrivateAsync(CancellationToken cancellationToken = default) =>
        Task.FromResult(new PrivateFileMoveResult(0, 0));
}
