using Hangfire;
using Hangfire.MemoryStorage;
using Hangfire.PostgreSql;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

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

                var jobsOptions = provider.GetService<IOptions<JobsOptions>>()?.Value ?? new JobsOptions();
                var conn = connectionString(provider);
                if (!string.IsNullOrWhiteSpace(conn))
                {
                    config.UsePostgreSqlStorage(opts => opts.UseNpgsqlConnection(conn), new PostgreSqlStorageOptions
                    {
                        SchemaName = "hangfire",
                        PrepareSchemaIfNecessary = true,
                        QueuePollInterval = TimeSpan.FromSeconds(Math.Clamp(jobsOptions.QueuePollIntervalSeconds, 5, 300)),
                        InvisibilityTimeout = TimeSpan.FromMinutes(30),
                        DistributedLockTimeout = TimeSpan.FromMinutes(10),
                    });
                }
                else
                {
                    config.UseMemoryStorage();
                }
            });

            services.AddHangfireServer((provider, serverOptions) =>
            {
                var jobsOptions = provider.GetService<IOptions<JobsOptions>>()?.Value ?? new JobsOptions();
                serverOptions.WorkerCount = Math.Clamp(jobsOptions.WorkerCount, 1, 20);
            });
            services.AddHostedService<HangfireJobScheduler>();
        }
        else
        {
            services.AddHostedService<ErrorLogRetentionHostedService>();
        }

        // Registered in both modes: the job trigger endpoint runs them even without Hangfire.
        services.AddTransient<ListingExpirationJob>();
        services.AddTransient<SubscriptionLifecycleJob>();
        services.AddTransient<OperationLockCleanupJob>();
        services.AddTransient<IdempotencyCleanupJob>();
        services.AddTransient<HousekeepingPurgeJob>();
        services.AddTransient<FilePurgeJob>();
        services.AddTransient<VideoPurgeJob>();
        services.AddTransient<PendingWorkDigestJob>();
        services.AddTransient<ThumbnailBackfillJob>();
        services.AddScoped<Application.Features.Jobs.IScheduledJobRunner, ScheduledJobRunner>();

        services.AddSingleton<BackgroundWorkQueue>();
        services.AddSingleton<Application.Common.Interfaces.IBackgroundWorkDispatcher>(sp => sp.GetRequiredService<BackgroundWorkQueue>());
        services.AddHostedService(sp => sp.GetRequiredService<BackgroundWorkQueue>());

        return services;
    }
}
