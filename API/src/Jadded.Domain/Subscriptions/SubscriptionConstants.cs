namespace Jadded.Domain.Subscriptions;

public static class SubscriptionPlanCodes
{
    public const string Starter = "starter";
    public const string HomeRefresh = "home_refresh";
    public const string FullMove = "full_move";
    public const string ProUnlimited = "pro_unlimited";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Starter,
        HomeRefresh,
        FullMove,
        ProUnlimited,
    };
}

public static class SubscriptionStatuses
{
    public const string PendingPayment = "PendingPayment";
    public const string Active = "Active";
    public const string Expired = "Expired";
    public const string Cancelled = "Cancelled";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        PendingPayment,
        Active,
        Expired,
        Cancelled,
    };
}

public static class SubscriptionPaymentMethods
{
    public const string Free = "Free";
    public const string Paymob = "Paymob";
    public const string Kashier = "Kashier";
    public const string InstaPay = "InstaPay";
    public const string VodafoneCash = "VodafoneCash";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Free,
        Paymob,
        Kashier,
        InstaPay,
        VodafoneCash,
    };
}
