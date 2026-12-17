using Microsoft.Extensions.DependencyInjection;
using Refit;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Infrastructure.Files;
using RadiBoilerplate.Infrastructure.Http;
using RadiBoilerplate.Infrastructure.Security;

namespace RadiBoilerplate.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<ISecretProtector, AesGcmSecretProtector>();
        services.AddSingleton<ITokenService, JwtTokenService>();
        services.AddSingleton<IPasswordHasherService, PasswordHasherService>();
        services.AddScoped<IFileStorage, LocalFileStorage>();

        services.AddRefitClient<ISampleExternalRefitApi>()
            .ConfigureHttpClient(client => client.BaseAddress = new Uri("https://httpbin.org"))
            .AddExternalHttpDefaults(enableRetries: true, logBodies: true);

        return services;
    }
}
