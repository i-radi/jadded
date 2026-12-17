using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.DependencyInjection.Extensions;
using RadiBoilerplate.Api.Authentication;
using RadiBoilerplate.Api.Http;
using RadiBoilerplate.Application;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.BackgroundJobs;
using RadiBoilerplate.Infrastructure;
using RadiBoilerplate.Infrastructure.Files;
using RadiBoilerplate.Infrastructure.Security;
using RadiBoilerplate.Persistence;

const int MaxRequestBodyBytes = 1_048_576; // 1 MB

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(kestrel => kestrel.Limits.MaxRequestBodySize = MaxRequestBodyBytes);

builder.Services.AddApplication();

var writesSwaggerFile = System.Reflection.Assembly.GetEntryAssembly()?.GetName().Name == "GetDocument.Insider";
builder.Services.AddPersistence(provider => DatabaseConnection.From(provider.GetRequiredService<IConfiguration>()));
builder.Services.AddInfrastructure();
builder.Services.AddBackgroundJobs(provider => DatabaseConnection.From(provider.GetRequiredService<IConfiguration>()));
if (writesSwaggerFile)
{
    builder.Services.RemoveAll<IHostedService>();
}

builder.Services.AddAppAuthentication(builder.Configuration);
builder.Services.Configure<FileStorageOptions>(builder.Configuration.GetSection(FileStorageOptions.SectionName));
builder.Services.Configure<JobsOptions>(builder.Configuration.GetSection(JobsOptions.SectionName));
builder.Services.Configure<MigrationOptions>(builder.Configuration.GetSection(MigrationOptions.SectionName));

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

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(cors =>
{
    cors.AddDefaultPolicy(policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod()
                .AllowCredentials();
        }
        else
        {
            policy.AllowAnyOrigin()
                .AllowAnyHeader()
                .AllowAnyMethod();
        }
    });
});

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<IRequestHeaderAccessor, HttpContextRequestHeaderAccessor>();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();

builder.Services.ConfigureHttpJsonOptions(json => JsonSetup.Configure(json.SerializerOptions));
builder.Services
    .AddControllers()
    .AddJsonOptions(json => JsonSetup.Configure(json.JsonSerializerOptions))
    .ConfigureApiBehaviorOptions(api => api.InvalidModelStateResponseFactory = InvalidRequestResponse.Create);

builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddResponseCompression(compression => compression.EnableForHttps = true);

builder.Services.AddHealthChecks()
    .AddCheck<DatabaseHealthCheck>("database", tags: ["ready"]);

builder.Services.AddOpenApi();

builder.Services.Configure<ForwardedHeadersOptions>(forwarded =>
{
    forwarded.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    forwarded.KnownIPNetworks.Clear();
    forwarded.KnownProxies.Clear();
});

var app = builder.Build();

app.UseForwardedHeaders();
app.UseMiddleware<RequestContextLoggingMiddleware>();
app.UseExceptionHandler(_ => { });
app.UseResponseCompression();
app.UseMiddleware<InboundWebhookLoggingMiddleware>();

if (!app.Environment.IsProduction())
{
    app.MapOpenApi().AllowAnonymous();
    app.UseSwaggerUI(ui => ui.SwaggerEndpoint("/openapi/v1.json", "RadiBoilerplate API v1"));
}

app.UseCors();
app.UseAuthentication();
app.UseMiddleware<UserLoggingScopeMiddleware>();
app.UseAuthorization();

app.MapControllers();

app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false }).AllowAnonymous();
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") }).AllowAnonymous();

app.Run();

public partial class Program;
