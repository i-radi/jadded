using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Files;

namespace Jadded.Infrastructure.Files;

/// <summary>The app still starts without a private bucket, but the owner must be able to see why uploads fail.</summary>
public sealed partial class PrivateStorageStartupCheck(
    IOptions<FileStorageOptions> options,
    ILogger<PrivateStorageStartupCheck> logger) : IHostedService
{
    public Task StartAsync(CancellationToken cancellationToken)
    {
        var storage = options.Value;
        var missing = storage.Provider.Trim().ToLowerInvariant() switch
        {
            "r2" => !BucketRouter.IsPrivateBucketUsable(storage.R2.Bucket, storage.R2.PrivateBucket),
            "s3" => !BucketRouter.IsPrivateBucketUsable(storage.S3.Bucket, storage.S3.PrivateBucket),
            _ => false,
        };

        if (missing)
        {
            LogMissing(logger, storage.Provider);
        }

        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    [LoggerMessage(Level = LogLevel.Error, Message = "No private bucket is configured for the '{Provider}' storage provider (PrivateBucket must be set and differ from Bucket). Payment screenshot uploads are refused and existing ones are not moved.")]
    private static partial void LogMissing(ILogger logger, string provider);
}
