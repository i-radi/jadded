namespace Jadded.Domain.Listings;

public static class ListingConditions
{
    public const string NewSealed = "NewSealed";
    public const string LikeNew = "LikeNew";
    public const string UsedGood = "UsedGood";
    public const string NeedsMaintenance = "NeedsMaintenance";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        NewSealed,
        LikeNew,
        UsedGood,
        NeedsMaintenance,
    };

    public static bool IsValid(string? condition) =>
        !string.IsNullOrWhiteSpace(condition) && All.Contains(condition);
}

public static class ListingStatuses
{
    public const string Draft = "Draft";
    public const string PendingReview = "PendingReview";
    public const string Approved = "Approved";
    public const string NeedsRevision = "NeedsRevision";
    public const string Rejected = "Rejected";
    public const string Sold = "Sold";
    public const string Expired = "Expired";
    public const string SuspendedByReports = "SuspendedByReports";

    public static readonly IReadOnlyList<string> QuotaConsuming =
    [
        PendingReview,
        Approved,
        NeedsRevision,
        SuspendedByReports,
    ];
}
