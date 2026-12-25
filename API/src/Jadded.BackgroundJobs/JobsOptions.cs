namespace Jadded.BackgroundJobs;

public sealed class JobsOptions
{
    public const string SectionName = "Jobs";

    public bool Enabled { get; set; } = true;
    public string OperationLockCleanupCron { get; set; } = "*/5 * * * *";
    public string IdempotencyCleanupCron { get; set; } = "0 * * * *";
    public string HousekeepingPurgeCron { get; set; } = "30 2 * * *";
    public string VideoPurgeCron { get; set; } = "10 * * * *";
    public string FilePurgeCron { get; set; } = "20 * * * *";
    public string ListingExpirationCron { get; set; } = "0 3 * * *";

    /// <summary>Daily: expire ended subscriptions and send the 3-day renewal reminder.</summary>
    public string SubscriptionLifecycleCron { get; set; } = "15 3 * * *";
    public string PendingWorkDigestCron { get; set; } = "40 * * * *";
    public string ThumbnailBackfillCron { get; set; } = "10 * * * *";
    public int ErrorLogRetentionDays { get; set; } = 7;
    public int WorkerCount { get; set; } = 2;
    public int QueuePollIntervalSeconds { get; set; } = 15;
}
