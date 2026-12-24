using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Domain.Categories;
using Jadded.Domain.Geo;
using Jadded.Domain.Listings;
using Jadded.Domain.Subscriptions;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Unit.Discovery;

/// <summary>A small Alexandria + Cairo marketplace shared by the Sprint 6 discovery tests.</summary>
internal sealed class DiscoveryWorld
{
    public required ApplicationDBContext Db { get; init; }
    public required FakeTimeProvider Clock { get; init; }
    public DateTime Now => Clock.GetUtcNow().UtcDateTime;

    public required Governorate Alexandria { get; init; }
    public required Governorate Cairo { get; init; }
    public required Governorate InactiveGovernorate { get; init; }

    /// <summary>Origin district used by the radius tests.</summary>
    public required District Smouha { get; init; }

    /// <summary>~0.4 km from Smouha.</summary>
    public required District SidiGaber { get; init; }

    /// <summary>~6.7 km from Smouha (inside 10 km).</summary>
    public required District Mid { get; init; }

    /// <summary>~17 km from Smouha (inside 25 km, outside 10 km).</summary>
    public required District Far { get; init; }

    /// <summary>~56 km from Smouha (outside 25 km, same governorate).</summary>
    public required District BorgElArab { get; init; }
    public required District InactiveDistrict { get; init; }
    public required District Maadi { get; init; }

    public required Category Appliances { get; init; }
    public required Category Fridges { get; init; }
    public required Category Washers { get; init; }
    public required Category Sofas { get; init; }

    public required User Individual { get; init; }
    public required User Merchant { get; init; }
    public required User ProSeller { get; init; }
    public required User BannedSeller { get; init; }
    public required User Buyer { get; init; }

    public required SubscriptionPlan StarterPlan { get; init; }
    public required SubscriptionPlan ProPlan { get; init; }

    public static async Task<DiscoveryWorld> CreateAsync()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var now = clock.GetUtcNow().UtcDateTime;
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"discovery-{Guid.NewGuid():N}")
            .Options;
        var db = new ApplicationDBContext(options);

        var alexandria = Gov("الإسكندرية", "Alexandria", "alexandria", true, 1);
        var cairo = Gov("القاهرة", "Cairo", "cairo", true, 2);
        var inactiveGov = Gov("الجيزة", "Giza", "giza", false, 3);

        var smouha = Dist(alexandria, "سموحة", "Smouha", 31.2156m, 29.9420m, true);
        var sidiGaber = Dist(alexandria, "سيدي جابر", "Sidi Gaber", 31.2188m, 29.9422m, true);
        var mid = Dist(alexandria, "وسط", "Mid", 31.2600m, 29.9900m, true);
        var far = Dist(alexandria, "بعيد", "Far", 31.3300m, 30.0600m, true);
        var borg = Dist(alexandria, "برج العرب", "Borg El Arab", 30.8442m, 29.5469m, true);
        var inactiveDistrict = Dist(alexandria, "غير مفعل", "Inactive", 31.2200m, 29.9500m, false);
        var maadi = Dist(cairo, "المعادي", "Maadi", 29.9602m, 31.2569m, true);

        var appliances = Cat(null, "أجهزة", "Appliances", "appliances");
        var fridges = Cat(appliances.Id, "ثلاجات", "Fridges", "fridges");
        var washers = Cat(appliances.Id, "غسالات", "Washers", "washers");
        var furniture = Cat(null, "أثاث", "Furniture", "furniture");
        var sofas = Cat(furniture.Id, "كنب", "Sofas", "sofas");

        var individual = MakeUser("Individual Seller", "+201011111111", UserAccountTypes.Individual, now);
        var merchant = MakeUser("Merchant Seller", "01022222222", UserAccountTypes.Merchant, now);
        merchant.ShowroomName = "Smouha Showroom";
        merchant.IsVerifiedMerchant = true;
        var proSeller = MakeUser("Pro Seller", "+201033333333", UserAccountTypes.Individual, now);
        var banned = MakeUser("Banned Seller", "+201044444444", UserAccountTypes.Individual, now);
        banned.IsBanned = true;
        var buyer = MakeUser("Buyer", "+201055555555", UserAccountTypes.Individual, now);

        var starter = Plan(SubscriptionPlanCodes.Starter, "بداية", "Starter", 1, 0m, 0, 0);
        var homeRefresh = Plan(SubscriptionPlanCodes.HomeRefresh, "توضيب", "Home Refresh", 5, 150m, 1, 0);
        var fullMove = Plan(SubscriptionPlanCodes.FullMove, "عِزال", "Full Move", 20, 450m, 2, 2);
        var pro = Plan(SubscriptionPlanCodes.ProUnlimited, "سوبر بيت", "Pro Unlimited", null, 1200m, 3, 0);

        db.Governorates.AddRange(alexandria, cairo, inactiveGov);
        db.Districts.AddRange(smouha, sidiGaber, mid, far, borg, inactiveDistrict, maadi);
        db.Categories.AddRange(appliances, fridges, washers, furniture, sofas);
        db.Users.AddRange(individual, merchant, proSeller, banned, buyer);
        db.SubscriptionPlans.AddRange(starter, homeRefresh, fullMove, pro);
        db.UserSubscriptions.Add(new UserSubscription
        {
            Id = Guid.NewGuid(),
            UserId = proSeller.Id,
            PlanId = pro.Id,
            Status = SubscriptionStatuses.Active,
            StartsAt = now.AddDays(-5),
            EndsAt = now.AddDays(25),
            PaymentMethod = SubscriptionPaymentMethods.Paymob,
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync();

        return new DiscoveryWorld
        {
            Db = db,
            Clock = clock,
            Alexandria = alexandria,
            Cairo = cairo,
            InactiveGovernorate = inactiveGov,
            Smouha = smouha,
            SidiGaber = sidiGaber,
            Mid = mid,
            Far = far,
            BorgElArab = borg,
            InactiveDistrict = inactiveDistrict,
            Maadi = maadi,
            Appliances = appliances,
            Fridges = fridges,
            Washers = washers,
            Sofas = sofas,
            Individual = individual,
            Merchant = merchant,
            ProSeller = proSeller,
            BannedSeller = banned,
            Buyer = buyer,
            StarterPlan = starter,
            ProPlan = pro,
        };
    }

    /// <summary>Adds an Approved, non-expired listing; tweak the returned entity before saving for other states.</summary>
    public Listing AddListing(
        User seller,
        District district,
        string title,
        decimal price = 5000m,
        Category? category = null,
        string condition = ListingConditions.UsedGood,
        double createdHoursAgo = 1,
        string description = "Clean item in good shape")
    {
        var listing = new Listing
        {
            Id = Guid.NewGuid(),
            SellerId = seller.Id,
            CategoryId = (category ?? Fridges).Id,
            GovernorateId = district.GovernorateId,
            DistrictId = district.Id,
            Title = title,
            Description = description,
            PriceEgp = price,
            Condition = condition,
            Status = ListingStatuses.Approved,
            AttributesJson = "{}",
            ApprovedAt = Now.AddHours(-createdHoursAgo),
            ExpiresAt = Now.AddDays(20),
            CreatedAt = Now.AddHours(-createdHoursAgo),
            UpdatedAt = Now.AddHours(-createdHoursAgo),
        };
        Db.Listings.Add(listing);
        return listing;
    }

    private static Governorate Gov(string ar, string en, string slug, bool active, int order) => new()
    {
        Id = Guid.NewGuid(),
        NameAr = ar,
        NameEn = en,
        Slug = slug,
        Latitude = 31.2m,
        Longitude = 29.9m,
        IsActive = active,
        DisplayOrder = order,
    };

    private static District Dist(Governorate gov, string ar, string en, decimal lat, decimal lon, bool active) => new()
    {
        Id = Guid.NewGuid(),
        GovernorateId = gov.Id,
        NameAr = ar,
        NameEn = en,
        Slug = en.ToLowerInvariant().Replace(' ', '-'),
        Latitude = lat,
        Longitude = lon,
        IsActive = active,
    };

    private static Category Cat(Guid? parentId, string ar, string en, string slug) => new()
    {
        Id = Guid.NewGuid(),
        ParentId = parentId,
        NameAr = ar,
        NameEn = en,
        Slug = slug,
        IsActive = true,
    };

    private static User MakeUser(string name, string? phone, string accountType, DateTime now) => new()
    {
        Id = Guid.NewGuid(),
        FullName = name,
        Email = $"{Guid.NewGuid():N}@jadded.eg",
        PasswordHash = "hash",
        PhoneNumber = phone,
        Role = UserRoles.User,
        IsActive = true,
        IsEmailVerified = true,
        AccountType = accountType,
        CreatedAt = now.AddDays(-90),
        UpdatedAt = now.AddDays(-90),
    };

    private static SubscriptionPlan Plan(string code, string ar, string en, int? max, decimal price, int weight, int boosts) => new()
    {
        Id = Guid.NewGuid(),
        Code = code,
        NameAr = ar,
        NameEn = en,
        MaxActiveListings = max,
        ListingDurationDays = 30,
        MonthlyPriceEgp = price,
        PriorityWeight = weight,
        FeaturedBoostsPerMonth = boosts,
        IsActive = true,
    };
}

internal sealed class DiscoveryTestUser(Guid id) : ICurrentUser
{
    public static DiscoveryTestUser Guest { get; } = new(Guid.Empty);

    public Guid Id => id;
    public string Email => "buyer@jadded.eg";
    public Guid? SessionId => null;
}
