using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Refit;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Application.Documents;
using RadiBoilerplate.Application.Files;
using RadiBoilerplate.Application.Integrations;
using RadiBoilerplate.Application.Notifications;
using RadiBoilerplate.Application.Payments;
using RadiBoilerplate.Infrastructure.Ai;
using RadiBoilerplate.Infrastructure.Auth;
using RadiBoilerplate.Infrastructure.Documents;
using RadiBoilerplate.Infrastructure.Email;
using RadiBoilerplate.Infrastructure.Files;
using RadiBoilerplate.Infrastructure.Http;
using RadiBoilerplate.Infrastructure.Notifications;
using RadiBoilerplate.Infrastructure.Payments;
using RadiBoilerplate.Infrastructure.Security;
using RadiBoilerplate.Infrastructure.Sms;

namespace RadiBoilerplate.Infrastructure;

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
