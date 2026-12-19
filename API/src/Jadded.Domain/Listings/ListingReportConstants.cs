namespace Jadded.Domain.Listings;

public static class ListingReportReasons
{
    public const string FakePrice = "FakePrice";
    public const string MisleadingCondition = "MisleadingCondition";
    public const string DisguisedMerchant = "DisguisedMerchant";
    public const string AlreadySold = "AlreadySold";
    public const string Scam = "Scam";
    public const string Inappropriate = "Inappropriate";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        FakePrice,
        MisleadingCondition,
        DisguisedMerchant,
        AlreadySold,
        Scam,
        Inappropriate,
    };

    public static bool IsValid(string? reason) =>
        !string.IsNullOrWhiteSpace(reason) && All.Contains(reason);
}

public static class ListingReportStatuses
{
    public const string Open = "Open";
    public const string Upheld = "Upheld";
    public const string Dismissed = "Dismissed";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Open,
        Upheld,
        Dismissed,
    };

    public static bool IsValid(string? status) =>
        !string.IsNullOrWhiteSpace(status) && All.Contains(status);
}
