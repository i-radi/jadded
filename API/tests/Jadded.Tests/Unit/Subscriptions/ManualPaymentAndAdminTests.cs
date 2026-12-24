using System.Net;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Features.AdminPayments;
using Jadded.Application.Features.AdminSubscriptions;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Subscriptions;
using Jadded.Tests.Unit.Discovery;

namespace Jadded.Tests.Unit.Subscriptions;

public sealed class ManualPaymentAndAdminTests
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1];
    private static readonly Guid AdminId = Guid.NewGuid();

    private static async Task<string> UploadAsync(FakeFileStorage storage, Guid userId)
    {
        using var stream = new MemoryStream(Jpeg);
        var response = await new UploadPaymentProofScreenshotHandler(storage, new DiscoveryTestUser(userId), SubscriptionTestKit.PaidSettings())
            .Handle(new UploadPaymentProofScreenshotRequest(stream, Jpeg.Length), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return response.Data!.StorageKey;
    }

    private static Task<Response<ManualPaymentProofResponse>> SubmitAsync(
        DiscoveryWorld world,
        FakeFileStorage storage,
        Guid userId,
        string? planCode,
        string? method,
        string? reference,
        string? key,
        FakeAppSettingsStore? settings = null) =>
        new SubmitManualPaymentProofHandler(
                world.Db,
                new DiscoveryTestUser(userId),
                SubscriptionTestKit.PaymentOptions(settings ?? SubscriptionTestKit.ManualSettings()),
                SubscriptionTestKit.PaidSettings(),
                world.Clock)
            .Handle(new SubmitManualPaymentProofRequest(planCode, method, reference, key), CancellationToken.None);

    [Fact]
    public async Task Screenshot_AcceptsRealImagesOnly_AndStoresUnderTheUsersOwnFolder()
    {
        var storage = new FakeFileStorage { PublicBaseUrl = "https://cdn.jadded.test" };
        var userId = Guid.NewGuid();
        var handler = new UploadPaymentProofScreenshotHandler(storage, new DiscoveryTestUser(userId), SubscriptionTestKit.PaidSettings());

        using var image = new MemoryStream(Jpeg);
        var ok = await handler.Handle(new UploadPaymentProofScreenshotRequest(image, Jpeg.Length), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Created, ok.StatusCode);
        Assert.StartsWith($"payment-proofs/{userId:N}/", ok.Data!.StorageKey, StringComparison.Ordinal);
        Assert.EndsWith(".jpg", ok.Data.StorageKey, StringComparison.Ordinal);
        Assert.Equal($"/api/subscriptions/manual-proof/screenshot/{ok.Data.StorageKey["payment-proofs/".Length..]}", ok.Data.Url);
        Assert.True(storage.Files.ContainsKey(ok.Data.StorageKey));

        var missing = await handler.Handle(new UploadPaymentProofScreenshotRequest(null, 0), CancellationToken.None);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, missing.StatusCode);
        Assert.Equal(ApiErrorCodes.PaymentProofRequired, missing.ErrorCode);

        using var text = new MemoryStream("this is not an image at all"u8.ToArray());
        var notImage = await handler.Handle(new UploadPaymentProofScreenshotRequest(text, text.Length), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.InvalidFileType, notImage.ErrorCode);

        using var big = new MemoryStream(Jpeg);
        var tooBig = await handler.Handle(new UploadPaymentProofScreenshotRequest(big, 5 * 1024 * 1024 + 1), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.FileTooLarge, tooBig.ErrorCode);
        Assert.Single(storage.Files);
    }

    [Fact]
    public async Task SubmitProof_CreatesPendingProofAndSubscriptionAtThePlanPrice()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var storage = new FakeFileStorage();
        var key = await UploadAsync(storage, world.Individual.Id);

        var response = await SubmitAsync(world, storage, world.Individual.Id, SubscriptionPlanCodes.FullMove, "instapay", " REF-123 ", key);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(ManualPaymentProofStatuses.Pending, response.Data!.Status);
        Assert.Equal(450m, response.Data.AmountEgp);

        var proof = await db.ManualPaymentProofs.SingleAsync();
        Assert.Equal(response.Data.ProofId, proof.Id);
        Assert.Equal("REF-123", proof.ReferenceNumber);
        Assert.Equal(SubscriptionPaymentMethods.InstaPay, proof.Method);
        Assert.Equal(key, proof.ScreenshotStorageKey);
        Assert.StartsWith("/api/subscriptions/manual-proof/screenshot/", proof.ScreenshotUrl, StringComparison.Ordinal);

        var subscription = await db.UserSubscriptions.SingleAsync(s => s.Id == response.Data.SubscriptionId);
        Assert.Equal(SubscriptionStatuses.PendingPayment, subscription.Status);
        Assert.Equal(SubscriptionPaymentMethods.InstaPay, subscription.PaymentMethod);
        Assert.Equal(450m, subscription.AmountEgp);

        // Nothing is granted until an Admin approves.
        var plan = await SubscriptionTestKit.Resolver(db, null, world.Clock).ResolveAsync(world.Individual.Id, CancellationToken.None);
        Assert.Equal(EffectivePlanSources.Free, plan.Source);
    }

    [Fact]
    public async Task SubmitProof_Errors_MissingParts_Duplicates_PendingAndUnavailableMethods()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var storage = new FakeFileStorage();
        var me = world.Individual.Id;
        var key = await UploadAsync(storage, me);
        var someoneElsesKey = await UploadAsync(storage, world.Merchant.Id);

        async Task ExpectAsync(HttpStatusCode status, string code, Task<Response<ManualPaymentProofResponse>> call)
        {
            var response = await call;
            Assert.Equal(status, response.StatusCode);
            Assert.Equal(code, response.ErrorCode);
        }

        const string plan = SubscriptionPlanCodes.HomeRefresh;
        await ExpectAsync(HttpStatusCode.UnprocessableEntity, ApiErrorCodes.ValidationError, SubmitAsync(world, storage, me, plan, "Paymob", "R1", key));
        await ExpectAsync(HttpStatusCode.UnprocessableEntity, ApiErrorCodes.PaymentProofRequired, SubmitAsync(world, storage, me, plan, "InstaPay", "  ", key));
        await ExpectAsync(HttpStatusCode.UnprocessableEntity, ApiErrorCodes.PaymentProofRequired, SubmitAsync(world, storage, me, plan, "InstaPay", "R1", null));
        await ExpectAsync(HttpStatusCode.UnprocessableEntity, ApiErrorCodes.PaymentProofRequired, SubmitAsync(world, storage, me, plan, "InstaPay", "R1", someoneElsesKey));
        await ExpectAsync(HttpStatusCode.UnprocessableEntity, ApiErrorCodes.PaymentProofRequired, SubmitAsync(world, storage, me, plan, "InstaPay", "R1", "https://evil.example/x.jpg"));
        await ExpectAsync(HttpStatusCode.NotFound, ApiErrorCodes.PlanNotFound, SubmitAsync(world, storage, me, "platinum", "InstaPay", "R1", key));
        await ExpectAsync(HttpStatusCode.UnprocessableEntity, ApiErrorCodes.PlanNotPurchasable, SubmitAsync(world, storage, me, SubscriptionPlanCodes.Starter, "InstaPay", "R1", key));

        // Only InstaPay has receiver details in ManualSettings().
        await ExpectAsync(HttpStatusCode.ServiceUnavailable, ApiErrorCodes.ManualPaymentUnavailable, SubmitAsync(world, storage, me, plan, "VodafoneCash", "R1", key));
        Assert.Empty(await db.ManualPaymentProofs.ToListAsync());

        Assert.True((await SubmitAsync(world, storage, me, plan, "InstaPay", "R1", key)).Succeeded);
        await ExpectAsync(HttpStatusCode.Conflict, ApiErrorCodes.PaymentProofAlreadyPending, SubmitAsync(world, storage, me, plan, "InstaPay", "R2", key));

        // The same transfer cannot pay for a second account, whatever the letter case.
        await ExpectAsync(
            HttpStatusCode.Conflict,
            ApiErrorCodes.DuplicatePaymentReference,
            SubmitAsync(world, storage, world.Merchant.Id, plan, "InstaPay", "r1", someoneElsesKey));

        // After a rejection the reference is free again and the seller may resubmit.
        var first = await db.ManualPaymentProofs.SingleAsync();
        first.Status = ManualPaymentProofStatuses.Rejected;
        await db.SaveChangesAsync();
        Assert.True((await SubmitAsync(world, storage, me, plan, "InstaPay", "R1", key)).Succeeded);
    }

    [Fact]
    public async Task Approve_ActivatesTheSubscription_AndASecondReviewIsRefused()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var storage = new FakeFileStorage();
        var notifier = new RecordingSubscriptionNotifier();
        var submitted = await SubmitAsync(
            world, storage, world.Individual.Id, SubscriptionPlanCodes.FullMove, "InstaPay", "REF-9", await UploadAsync(storage, world.Individual.Id));
        world.Clock.Advance(TimeSpan.FromHours(3));

        var handler = new ApproveManualPaymentProofHandler(
            db, new DiscoveryTestUser(AdminId), SubscriptionTestKit.Activator(db, notifier, world.Clock), world.Clock);
        var approved = await handler.Handle(new ApproveManualPaymentProofRequest(submitted.Data!.ProofId, " checked on the bank app "), CancellationToken.None);

        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        Assert.Equal(ManualPaymentProofStatuses.Approved, approved.Data!.Status);
        Assert.Equal("checked on the bank app", approved.Data.AdminNote);
        Assert.Equal(world.Now, approved.Data.ReviewedAt);
        Assert.Equal(world.Individual.FullName, approved.Data.UserName);
        Assert.Equal(SubscriptionPlanCodes.FullMove, approved.Data.PlanCode);

        var subscription = await db.UserSubscriptions.SingleAsync(s => s.Id == submitted.Data.SubscriptionId);
        Assert.Equal(SubscriptionStatuses.Active, subscription.Status);
        Assert.Equal(world.Now, subscription.StartsAt);
        Assert.Equal(world.Now.AddDays(30), subscription.EndsAt);
        Assert.Equal((SubscriptionPushTypes.Activated, world.Individual.Id, subscription.Id, "Full Move"), Assert.Single(notifier.Sent));

        var actions = await db.AuditLogs.Select(a => a.Action).ToListAsync();
        Assert.Contains("PAYMENT_PROOF_APPROVED", actions);
        Assert.Contains("SUBSCRIPTION_ACTIVATED", actions);

        var plan = await SubscriptionTestKit.Resolver(db, null, world.Clock).ResolveAsync(world.Individual.Id, CancellationToken.None);
        Assert.Equal(SubscriptionPlanCodes.FullMove, plan.Code);

        var again = await handler.Handle(new ApproveManualPaymentProofRequest(submitted.Data.ProofId, null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(ApiErrorCodes.PaymentProofNotPending, again.ErrorCode);

        var unknown = await handler.Handle(new ApproveManualPaymentProofRequest(Guid.NewGuid(), null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal(ApiErrorCodes.PaymentProofNotFound, unknown.ErrorCode);
    }

    [Fact]
    public async Task Reject_RequiresAReason_CancelsThePendingSubscription_AndTellsTheSeller()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var storage = new FakeFileStorage();
        var notifier = new RecordingSubscriptionNotifier();
        var submitted = await SubmitAsync(
            world, storage, world.Individual.Id, SubscriptionPlanCodes.HomeRefresh, "InstaPay", "REF-7", await UploadAsync(storage, world.Individual.Id));
        var handler = new RejectManualPaymentProofHandler(db, new DiscoveryTestUser(AdminId), notifier, world.Clock);

        var noReason = await handler.Handle(new RejectManualPaymentProofRequest(submitted.Data!.ProofId, "   "), CancellationToken.None);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, noReason.StatusCode);
        Assert.Equal(ApiErrorCodes.ValidationError, noReason.ErrorCode);
        Assert.Equal(ManualPaymentProofStatuses.Pending, (await db.ManualPaymentProofs.SingleAsync()).Status);

        var rejected = await handler.Handle(new RejectManualPaymentProofRequest(submitted.Data.ProofId, "Amount does not match"), CancellationToken.None);
        Assert.Equal(HttpStatusCode.OK, rejected.StatusCode);
        Assert.Equal(ManualPaymentProofStatuses.Rejected, rejected.Data!.Status);
        Assert.Equal("Amount does not match", rejected.Data.AdminNote);

        Assert.Equal(SubscriptionStatuses.Cancelled, (await db.UserSubscriptions.SingleAsync(s => s.Id == submitted.Data.SubscriptionId)).Status);
        Assert.Equal(
            (SubscriptionPushTypes.PaymentProofRejected, world.Individual.Id, submitted.Data.SubscriptionId, "Amount does not match"),
            Assert.Single(notifier.Sent));
        Assert.Contains("PAYMENT_PROOF_REJECTED", await db.AuditLogs.Select(a => a.Action).ToListAsync());

        var again = await handler.Handle(new RejectManualPaymentProofRequest(submitted.Data.ProofId, "again"), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.PaymentProofNotPending, again.ErrorCode);
        Assert.Equal(
            ApiErrorCodes.PaymentProofNotFound,
            (await handler.Handle(new RejectManualPaymentProofRequest(Guid.NewGuid(), "x"), CancellationToken.None)).ErrorCode);

        // The seller sees the rejection and its reason on their subscription page.
        var mine = await new GetMySubscriptionHandler(db, new DiscoveryTestUser(world.Individual.Id), SubscriptionTestKit.Resolver(db, null, world.Clock), world.Clock)
            .Handle(new GetMySubscriptionRequest(), CancellationToken.None);
        Assert.Equal(ManualPaymentProofStatuses.Rejected, mine.Data!.Pending!.ManualProofStatus);
        Assert.Equal("Amount does not match", mine.Data.Pending.ManualProofNote);
    }

    [Fact]
    public async Task AdminList_PutsPendingFirstOldestOnTop_AndFiltersByStatusAndSearch()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var storage = new FakeFileStorage();

        var older = await SubmitAsync(world, storage, world.Individual.Id, SubscriptionPlanCodes.HomeRefresh, "InstaPay", "AAA-1", await UploadAsync(storage, world.Individual.Id));
        world.Clock.Advance(TimeSpan.FromHours(1));
        var reviewed = await SubmitAsync(world, storage, world.Merchant.Id, SubscriptionPlanCodes.FullMove, "InstaPay", "BBB-2", await UploadAsync(storage, world.Merchant.Id));
        world.Clock.Advance(TimeSpan.FromHours(1));
        var newer = await SubmitAsync(world, storage, world.Buyer.Id, SubscriptionPlanCodes.HomeRefresh, "InstaPay", "ZZZ-3", await UploadAsync(storage, world.Buyer.Id));
        await new RejectManualPaymentProofHandler(db, new DiscoveryTestUser(AdminId), new RecordingSubscriptionNotifier(), world.Clock)
            .Handle(new RejectManualPaymentProofRequest(reviewed.Data!.ProofId, "wrong amount"), CancellationToken.None);

        var handler = new ListManualPaymentProofsPagedHandler(db);
        var all = await handler.Handle(new ListManualPaymentProofsPagedRequest(1, 10, null, null), CancellationToken.None);
        Assert.Equal(3, all.Data!.Total);
        Assert.Equal([older.Data!.ProofId, newer.Data!.ProofId, reviewed.Data.ProofId], all.Data.Items.Select(i => i.Id).ToArray());
        Assert.Equal(world.Individual.Email, all.Data.Items[0].UserEmail);
        Assert.Equal("Home Refresh", all.Data.Items[0].PlanNameEn);
        Assert.Equal(150m, all.Data.Items[0].AmountEgp);

        var rejected = await handler.Handle(new ListManualPaymentProofsPagedRequest(1, 10, "rejected", null), CancellationToken.None);
        Assert.Equal(reviewed.Data.ProofId, Assert.Single(rejected.Data!.Items).Id);

        var byReference = await handler.Handle(new ListManualPaymentProofsPagedRequest(1, 10, null, "zzz"), CancellationToken.None);
        Assert.Equal(newer.Data.ProofId, Assert.Single(byReference.Data!.Items).Id);

        var paged = await handler.Handle(new ListManualPaymentProofsPagedRequest(2, 2, null, null), CancellationToken.None);
        Assert.Equal(reviewed.Data.ProofId, Assert.Single(paged.Data!.Items).Id);
    }

    [Fact]
    public async Task PaymentSettings_AreSavedTrimmed_AuditLogged_AndDriveWhatSellersAreOffered()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = new FakeAppSettingsStore();

        var updated = await new UpdatePaymentSettingsHandler(db, settings, new DiscoveryTestUser(AdminId), world.Clock)
            .Handle(new UpdatePaymentSettingsRequest(" jadded@instapay ", "Jadded LLC", null, "خلال ساعتين", "Within 2 hours"), CancellationToken.None);
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        Assert.Equal("jadded@instapay", updated.Data!.InstaPayAddress);

        var read = await new GetPaymentSettingsHandler(SubscriptionTestKit.PaymentOptions(settings)).Handle(new GetPaymentSettingsRequest(), CancellationToken.None);
        Assert.Equal("jadded@instapay", read.Data!.InstaPayAddress);
        Assert.Equal(string.Empty, read.Data.VodafoneCashNumber);
        Assert.Equal("Within 2 hours", read.Data.ManualReviewSlaTextEn);
        Assert.Equal("PAYMENT_SETTINGS_UPDATED", (await db.AuditLogs.SingleAsync()).Action);

        var offered = await new GetPaymentOptionsHandler(SubscriptionTestKit.PaymentOptions(settings))
            .Handle(new GetPaymentOptionsRequest(), CancellationToken.None);
        Assert.Equal(["InstaPay"], offered.Data!.Manual.Methods);
        Assert.Equal("Within 2 hours", offered.Data.Manual.ReviewSlaTextEn);

        var tooLong = await new UpdatePaymentSettingsHandler(db, settings, new DiscoveryTestUser(AdminId), world.Clock)
            .Handle(new UpdatePaymentSettingsRequest(new string('x', 200), null, null, null, null), CancellationToken.None);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, tooLong.StatusCode);
    }

    [Fact]
    public async Task UpdatePlan_ChangesTheLimits_Validates_AndProtectsStarter()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var handler = new UpdateSubscriptionPlanHandler(db, new DiscoveryTestUser(AdminId), world.Clock);
        var fullMove = EffectivePlanAndActivationTests.Plan(world, SubscriptionPlanCodes.FullMove);

        UpdateSubscriptionPlanRequest Request(Guid id, int? max = 25, int days = 45, decimal price = 500m, int weight = 2, int boosts = 3, bool active = true, string? nameEn = "Full Move") =>
            new(id, "عِزال", nameEn, max, days, price, weight, boosts, active);

        var ok = await handler.Handle(Request(fullMove.Id), CancellationToken.None);
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(25, ok.Data!.MaxActiveListings);
        Assert.Equal(45, fullMove.ListingDurationDays);
        Assert.Equal(500m, fullMove.MonthlyPriceEgp);
        Assert.Equal(3, fullMove.FeaturedBoostsPerMonth);
        var audit = await db.AuditLogs.SingleAsync();
        Assert.Equal("SUBSCRIPTION_PLAN_UPDATED", audit.Action);
        Assert.Contains("price=450", audit.OldValue, StringComparison.Ordinal);
        Assert.Contains("price=500", audit.NewValue, StringComparison.Ordinal);

        Assert.Null((await handler.Handle(Request(fullMove.Id, max: null), CancellationToken.None)).Data!.MaxActiveListings);

        foreach (var invalid in new[]
                 {
                     Request(fullMove.Id, max: 0),
                     Request(fullMove.Id, days: 0),
                     Request(fullMove.Id, price: -1m),
                     Request(fullMove.Id, price: 10.123m),
                     Request(fullMove.Id, weight: -1),
                     Request(fullMove.Id, boosts: -1),
                     Request(fullMove.Id, nameEn: " "),
                 })
        {
            var response = await handler.Handle(invalid, CancellationToken.None);
            Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
            Assert.Equal(ApiErrorCodes.ValidationError, response.ErrorCode);
        }

        var missing = await handler.Handle(Request(Guid.NewGuid()), CancellationToken.None);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal(ApiErrorCodes.PlanNotFound, missing.ErrorCode);

        foreach (var forbidden in new[] { Request(world.StarterPlan.Id, max: 1, price: 0m, active: false), Request(world.StarterPlan.Id, max: 1, price: 10m) })
        {
            var response = await handler.Handle(forbidden, CancellationToken.None);
            Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
            Assert.Equal(ApiErrorCodes.StarterPlanProtected, response.ErrorCode);
        }

        // Starter's limits can still be tuned while it stays free and active.
        Assert.True((await handler.Handle(Request(world.StarterPlan.Id, max: 2, price: 0m, weight: 0, boosts: 0, nameEn: "Starter"), CancellationToken.None)).Succeeded);

        // Inactive plans disappear from the public list but stay in the Admin one.
        await handler.Handle(Request(fullMove.Id, active: false), CancellationToken.None);
        var settings = SubscriptionTestKit.PaidSettings();
        var publicPlans = await new ListSubscriptionPlansHandler(db, SubscriptionTestKit.Resolver(db, settings, world.Clock), settings, world.Clock)
            .Handle(new ListSubscriptionPlansRequest(), CancellationToken.None);
        Assert.DoesNotContain(publicPlans.Data!.Plans, p => p.Code == SubscriptionPlanCodes.FullMove);
        Assert.Equal(3, publicPlans.Data.Plans.Count);
        var adminPlans = await new ListAdminSubscriptionPlansHandler(db).Handle(new ListAdminSubscriptionPlansRequest(), CancellationToken.None);
        Assert.False(adminPlans.Data!.Single(p => p.Code == SubscriptionPlanCodes.FullMove).IsActive);
        Assert.Equal(4, adminPlans.Data!.Count);
    }

    [Fact]
    public async Task FeatureFlags_RoundTrip_AndEnablingThePromoNeedsAnActivePaidPlan()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var settings = SubscriptionTestKit.PaidSettings();
        var handler = new UpdateFeatureFlagsHandler(db, settings, new DiscoveryTestUser(AdminId), world.Clock);
        var endsAt = world.Now.AddDays(10);

        var defaults = await new GetFeatureFlagsHandler(settings).Handle(new GetFeatureFlagsRequest(), CancellationToken.None);
        Assert.False(defaults.Data!.LaunchPromoEnabled);
        Assert.False(defaults.Data.RequireWhatsAppOtpOnFirstListing);
        Assert.Null(defaults.Data.LaunchPromoEndsAt);

        var saved = await handler.Handle(new UpdateFeatureFlagsRequest(true, "Home_Refresh", endsAt, 25m, true), CancellationToken.None);
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var read = await new GetFeatureFlagsHandler(settings).Handle(new GetFeatureFlagsRequest(), CancellationToken.None);
        Assert.Equal(new FeatureFlagsDto(true, SubscriptionPlanCodes.HomeRefresh, endsAt, 25m, true, true, false, 1, 1, 30), read.Data);
        Assert.Equal("FEATURE_FLAGS_UPDATED", (await db.AuditLogs.SingleAsync()).Action);

        // The public price list and the resolver both see it straight away.
        var plans = await new ListSubscriptionPlansHandler(db, SubscriptionTestKit.Resolver(db, settings, world.Clock), settings, world.Clock)
            .Handle(new ListSubscriptionPlansRequest(), CancellationToken.None);
        Assert.Equal(new LaunchPromoDto(true, SubscriptionPlanCodes.HomeRefresh, endsAt), plans.Data!.LaunchPromo);
        Assert.Equal(25m, plans.Data.SingleBoostPriceEgp);
        Assert.Equal(
            EffectivePlanSources.LaunchPromo,
            (await SubscriptionTestKit.Resolver(db, settings, world.Clock).ResolveAsync(world.Individual.Id, CancellationToken.None)).Source);

        foreach (var invalid in new[]
                 {
                     new UpdateFeatureFlagsRequest(true, SubscriptionPlanCodes.Starter, null, 25m, false),
                     new UpdateFeatureFlagsRequest(false, "platinum", null, 25m, false),
                     new UpdateFeatureFlagsRequest(false, SubscriptionPlanCodes.HomeRefresh, null, -1m, false),
                 })
        {
            var response = await handler.Handle(invalid, CancellationToken.None);
            Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
            Assert.Equal(ApiErrorCodes.ValidationError, response.ErrorCode);
        }

        EffectivePlanAndActivationTests.Plan(world, SubscriptionPlanCodes.FullMove).IsActive = false;
        await db.SaveChangesAsync();
        var inactivePlan = await handler.Handle(new UpdateFeatureFlagsRequest(true, SubscriptionPlanCodes.FullMove, null, 25m, false), CancellationToken.None);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, inactivePlan.StatusCode);

        // Rejected updates changed nothing; switching the promo off is always allowed.
        Assert.True((await new GetFeatureFlagsHandler(settings).Handle(new GetFeatureFlagsRequest(), CancellationToken.None)).Data!.LaunchPromoEnabled);
        Assert.True((await handler.Handle(new UpdateFeatureFlagsRequest(false, null, null, 25m, false), CancellationToken.None)).Succeeded);
        var off = await new GetFeatureFlagsHandler(settings).Handle(new GetFeatureFlagsRequest(), CancellationToken.None);
        Assert.False(off.Data!.LaunchPromoEnabled);
        Assert.Equal(SubscriptionPlanCodes.HomeRefresh, off.Data.LaunchPromoPlanCode);
    }
}
