using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Sentry.Extensibility;
using Jadded.Api.Authentication;
using Jadded.Api.Http;
using Jadded.Application;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Jobs;
using Jadded.Application.Files;
using Jadded.Application.Integrations;
using Jadded.Application.Notifications;
using Jadded.Application.Payments;
using Jadded.BackgroundJobs;
using Jadded.Infrastructure;
using Jadded.Infrastructure.Email;
using Jadded.Infrastructure.Security;
using Jadded.Persistence;
using Jadded.Persistence.Logging;

const int MaxRequestBodyBytes = 1_048_576; // 1 MB

var builder = WebApplication.CreateBuilder(args);

LoggingSetup.Configure(builder.Logging, builder.Environment);

builder.WebHost.ConfigureKestrel(kestrel => kestrel.Limits.MaxRequestBodySize = MaxRequestBodyBytes);

var writesSwaggerFile = System.Reflection.Assembly.GetEntryAssembly()?.GetName().Name == "GetDocument.Insider";

// Error reporting is optional: no DSN means the SDK is not loaded at all.
var sentryDsn = builder.Configuration["Sentry:Dsn"]?.Trim();
if (!writesSwaggerFile && SentryScrubbing.IsUsableDsn(sentryDsn))
{
    builder.Services.AddSingleton<ISentryEventProcessor, SentryRequestTags>();
    builder.WebHost.UseSentry(sentry =>
    {
        sentry.Dsn = sentryDsn;
        SentryScrubbing.Configure(sentry, builder.Configuration["Deployment:Environment"]);
    });
}

builder.Services.AddApplication();

builder.Services.AddPersistence(provider => DatabaseConnection.From(provider.GetRequiredService<IConfiguration>()));
builder.Services.AddInfrastructure();
var jobsEnabled = builder.Configuration.GetValue("Jobs:Enabled", true);
builder.Services.AddBackgroundJobs(
    provider => DatabaseConnection.DirectFrom(provider.GetRequiredService<IConfiguration>()),
    jobsEnabled: jobsEnabled);
if (writesSwaggerFile)
{
    builder.Services.RemoveAll<IHostedService>();
}

builder.Services.AddAppAuthentication(builder.Configuration);
builder.Services.AddAllowedHostsFilter();
builder.Services.AddAppRateLimiting(builder.Configuration);

builder.Services.Configure<FileStorageOptions>(builder.Configuration.GetSection(FileStorageOptions.SectionName));
builder.Services.Configure<JobsOptions>(builder.Configuration.GetSection(JobsOptions.SectionName));
builder.Services.Configure<JobTriggerOptions>(builder.Configuration.GetSection(JobTriggerOptions.SectionName));
builder.Services.Configure<MigrationOptions>(builder.Configuration.GetSection(MigrationOptions.SectionName));
builder.Services.Configure<BootstrapAdminOptions>(builder.Configuration.GetSection(BootstrapAdminOptions.SectionName));
builder.Services.Configure<TestToolsOptions>(builder.Configuration.GetSection(TestToolsOptions.SectionName));
builder.Services.Configure<PublicWebOptions>(builder.Configuration.GetSection(PublicWebOptions.SectionName));
builder.Services.Configure<EmailOptions>(builder.Configuration.GetSection(EmailOptions.SectionName));
builder.Services.PostConfigure<EmailOptions>(opts => EmailOptionsConfiguration.ApplyFallbacks(opts, builder.Configuration));
builder.Services.Configure<PaymentProviderOptions>(builder.Configuration.GetSection(PaymentProviderOptions.SectionName));
builder.Services.Configure<SmsOptions>(builder.Configuration.GetSection(SmsOptions.SectionName));
builder.Services.Configure<PushOptions>(builder.Configuration.GetSection(PushOptions.SectionName));
builder.Services.Configure<WhatsappOptions>(builder.Configuration.GetSection(WhatsappOptions.SectionName));
builder.Services.Configure<OAuthOptions>(builder.Configuration.GetSection(OAuthOptions.SectionName));
builder.Services.Configure<AiOptionsSettings>(builder.Configuration.GetSection(AiOptionsSettings.SectionName));
builder.Services.Configure<ExchangeRateOptions>(builder.Configuration.GetSection(ExchangeRateOptions.SectionName));

builder.Services.AddStartupOptionsValidation(writesSwaggerFile);

builder.Services.AddOptions<SecretsOptions>()
    .Bind(builder.Configuration.GetSection(SecretsOptions.SectionName))
    .Validate<IHostEnvironment>(
        (options, environment) => writesSwaggerFile || !environment.IsProduction() || SecretsOptions.IsValidKey(options.EncryptionKey),
        "Secrets:EncryptionKey must be 32 random bytes written as base64 (openssl rand -base64 32).")
    .ValidateOnStart();

builder.Services.AddOptions<AuthOptions>()
    .Bind(builder.Configuration.GetSection(AuthOptions.SectionName))
    .Validate<IHostEnvironment>(
        (options, environment) => writesSwaggerFile || !environment.IsProduction() || AuthOptions.IsValidSigningKey(options.SigningKey),
        "Auth:SigningKey must be at least 32 bytes and not use the insecure development default in Production.")
    .ValidateOnStart();

builder.Services.AddOptions<DeploymentOptions>()
    .Bind(builder.Configuration.GetSection(DeploymentOptions.SectionName))
    .Validate(options => DeploymentOptions.IsKnown(options.Environment),
        "Deployment:Environment must be 'development', 'qa', 'sit', 'staging', 'uat', or 'production'.")
    .ValidateOnStart();

builder.Services.AddAppCors(writesSwaggerFile);
builder.Services.Configure<BffOptions>(builder.Configuration.GetSection(BffOptions.SectionName));

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<IRequestHeaderAccessor, HttpContextRequestHeaderAccessor>();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();

if (!writesSwaggerFile)
{
    builder.Services.AddSingleton<ILoggerProvider, DatabaseLoggerProvider>();
}

builder.Services.ConfigureHttpJsonOptions(json => JsonSetup.Configure(json.SerializerOptions));
builder.Services
    .AddControllers()
    .AddJsonOptions(json => JsonSetup.Configure(json.JsonSerializerOptions))
    .ConfigureApiBehaviorOptions(api => api.InvalidModelStateResponseFactory = InvalidRequestResponse.Create);

builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddSingleton<VideoUploadSlots>();
builder.Services.AddResponseCompression(compression => compression.EnableForHttps = true);

builder.Services.AddHealthChecks()
    .AddCheck<DatabaseHealthCheck>("database", tags: ["ready"])
    .AddCheck<JobsHealthCheck>("jobs", tags: ["jobs"]);

builder.Services.AddOpenApi(openapi => openapi.AddDocumentTransformer<OpenApiDocumentSetup>());

builder.Services.Configure<ForwardedHeadersOptions>(forwarded =>
{
    forwarded.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    forwarded.ForwardLimit = 1;
    forwarded.KnownIPNetworks.Clear();
    forwarded.KnownProxies.Clear();
});

var app = builder.Build();

if (!string.IsNullOrEmpty(sentryDsn) && !SentryScrubbing.IsUsableDsn(sentryDsn))
{
    SentryScrubbing.LogUnusableDsn(app.Logger);
}

app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseMiddleware<AllowedHostsMiddleware>();
app.UseForwardedHeaders();
app.UseMiddleware<ForwardedClientIpMiddleware>();
app.UseMiddleware<RequestContextLoggingMiddleware>();
app.UseExceptionHandler(_ => { });
app.UseResponseCompression();
app.Use(TokenResponseCompression.SkipForTokenRoutes);
app.UseMiddleware<InboundWebhookLoggingMiddleware>();

if (ApiDescriptionExposure.IsServed(app.Environment, app.Configuration))
{
    app.MapOpenApi().AllowAnonymous();
    app.UseSwaggerUI(ui => ui.SwaggerEndpoint("/openapi/v1.json", "Jadded API v1"));
}

app.UseCors();
app.UseAuthentication();
app.UseMiddleware<UserLoggingScopeMiddleware>();
app.UseRateLimiter();
app.UseAuthorization();
app.UseMiddleware<ConfirmReferencedUploadsMiddleware>();

app.MapControllers();

app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false }).DisableRateLimiting().AllowAnonymous();
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") }).DisableRateLimiting().AllowAnonymous();
app.MapHealthChecks("/health/jobs", new HealthCheckOptions { Predicate = check => check.Tags.Contains("jobs") }).DisableRateLimiting().AllowAnonymous();

app.Run();

public partial class Program;
