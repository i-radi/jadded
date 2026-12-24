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

    public static readonly IReadOnlySet<string> Online = new HashSet<string>(StringComparer.Ordinal)
    {
        Paymob,
        Kashier,
    };

    public static readonly IReadOnlySet<string> Manual = new HashSet<string>(StringComparer.Ordinal)
    {
        InstaPay,
        VodafoneCash,
    };
}

public static class ManualPaymentProofStatuses
{
    public const string Pending = "Pending";
    public const string Approved = "Approved";
    public const string Rejected = "Rejected";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Pending,
        Approved,
        Rejected,
    };
}

public static class EffectivePlanSources
{
    public const string Subscription = "Subscription";
    public const string LaunchPromo = "LaunchPromo";
    public const string Free = "Free";
}

public static class SubscriptionRules
{
    /// <summary>Every paid cycle lasts 30 days.</summary>
    public const int CycleDays = 30;

    /// <summary>A boost keeps a listing featured for 7 days.</summary>
    public const int BoostDays = 7;

    /// <summary>Sellers are reminded this many days before their plan ends.</summary>
    public const int ExpiryReminderDays = 3;
}
