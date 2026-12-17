using Hangfire;
using Hangfire.MemoryStorage;
using Hangfire.PostgreSql;
using Microsoft.Extensions.DependencyInjection;

namespace Jadded.BackgroundJobs;

public static class DependencyInjection
{
    public static IServiceCollection AddBackgroundJobs(
        this IServiceCollection services,
        Func<IServiceProvider, string?> connectionString,
        bool jobsEnabled = true)
    {
        if (jobsEnabled)
        {
            services.AddHangfire((provider, config) =>
            {
                config.SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
                    .UseSimpleAssemblyNameTypeSerializer()
                    .UseRecommendedSerializerSettings();

                var conn = connectionString(provider);
                if (!string.IsNullOrWhiteSpace(conn))
                {
                    config.UsePostgreSqlStorage(opts => opts.UseNpgsqlConnection(conn), new PostgreSqlStorageOptions
                    {
                        SchemaName = "hangfire",
                        PrepareSchemaIfNecessary = true,
                    });
                }
                else
                {
                    config.UseMemoryStorage();
                }
            });

            services.AddHangfireServer();
            services.AddHostedService<HangfireJobScheduler>();
        }
        else
        {
            services.AddHostedService<ErrorLogRetentionHostedService>();
        }

        services.AddSingleton<BackgroundWorkQueue>();
        services.AddSingleton<Application.Common.Interfaces.IBackgroundWorkDispatcher>(sp => sp.GetRequiredService<BackgroundWorkQueue>());
        services.AddHostedService(sp => sp.GetRequiredService<BackgroundWorkQueue>());

        return services;
    }
}
