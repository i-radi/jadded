using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Npgsql;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Persistence.Context;
using Jadded.Persistence.Interceptors;
using Jadded.Persistence.Logging;

namespace Jadded.Persistence;

public static class DependencyInjection
{
    public static IServiceCollection AddPersistence(this IServiceCollection services, Func<IServiceProvider, string?> connectionString)
    {
        services.AddSingleton(provider => NpgsqlDataSource.Create(
            connectionString(provider) is { Length: > 0 } value
                ? value
                : throw new InvalidOperationException("The database connection string is missing (ConnectionStrings:Database).")));

        services.AddDbContext<ApplicationDBContext>((serviceProvider, options) =>
        {
            if (serviceProvider.GetService<NpgsqlDataSource>() is { } dataSource)
            {
                options.UseNpgsql(dataSource, npgsql => npgsql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(2), errorCodesToAdd: null));
            }

            var timeProvider = serviceProvider.GetRequiredService<TimeProvider>();
            var httpContextAccessor = serviceProvider.GetRequiredService<IHttpContextAccessor>();

            IInterceptor[] statefulInterceptors =
            [
                new AuditableEntityInterceptor(timeProvider, httpContextAccessor),
                new SoftDeleteInterceptor(timeProvider, serviceProvider.GetRequiredService<IActorContext>()),
            ];
            options.AddInterceptors([.. statefulInterceptors]);
        });

        services.AddScoped<IApplicationDBContext>(provider => provider.GetRequiredService<ApplicationDBContext>());
        services.AddScoped<IPersistenceOperations, EfPersistenceOperations>();
        services.AddScoped<IPessimisticLockService, PessimisticLockService>();
        services.AddSingleton<IActorContext, ActorContext>();

        services.AddHostedService(sp => new DatabaseMigrator(
            sp,
            sp.GetRequiredService<IOptions<MigrationOptions>>(),
            sp.GetRequiredService<ILogger<DatabaseMigrator>>()));
        services.AddScoped<Security.BootstrapAdminSeeder>();
        services.AddHostedService<Security.BootstrapAdminHostedService>();

        services.AddMemoryCache();
        services.AddSingleton<IErrorLogService, ErrorLogService>();
        services.AddSingleton<IHealthRecorder, JobHealthRecorder>();
        services.AddSingleton<IAccessTokenStateCheck, Security.CachedAccessTokenStateCheck>();
        services.AddSingleton<IAppSettingsStore, Settings.AppSettingsStore>();
        services.AddSingleton<IOperationLockManager, OperationLockManager>();
        services.AddSingleton<IIdempotencyStore, IdempotencyStore>();
        services.AddScoped<IDocumentNumberSequence, DocumentNumberSequence>();

        return services;
    }
}
