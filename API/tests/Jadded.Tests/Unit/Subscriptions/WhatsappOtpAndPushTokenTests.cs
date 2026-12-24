using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Devices;
using Jadded.Application.Features.Subscriptions;
using Jadded.Application.Integrations;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;
using Jadded.Tests.Unit.Discovery;

namespace Jadded.Tests.Unit.Subscriptions;

public sealed class WhatsappOtpAndPushTokenTests
{
    private sealed class OtpRig(DiscoveryWorld world, bool configured = true, string environment = "production")
    {
        public FakeWhatsappGateway Gateway { get; } = new();

        private WhatsappOtpService Service() =>
            new(
                world.Db,
                Gateway,
                Options.Create(configured
                    ? new WhatsappOptions { PhoneNumberId = "1234567890", AccessToken = "test-token" }
                    : new WhatsappOptions()),
                Options.Create(new DeploymentOptions { Environment = environment }),
                world.Clock,
                NullLogger<WhatsappOtpService>.Instance);

        public Task<Response<SendWhatsappOtpResponse>> SendAsync(Guid userId) =>
            new SendWhatsappOtpHandler(world.Db, new DiscoveryTestUser(userId), Service(), world.Clock)
                .Handle(new SendWhatsappOtpRequest(), CancellationToken.None);

        public Task<Response<VerifyWhatsappOtpResponse>> VerifyAsync(Guid userId, string? code) =>
            new VerifyWhatsappOtpHandler(world.Db, new DiscoveryTestUser(userId), world.Clock)
                .Handle(new VerifyWhatsappOtpRequest(code), CancellationToken.None);
    }

    private static string WrongCode(string code) => code == "000000" ? "000001" : "000000";

    [Fact]
    public async Task Send_DeliversAHashedCodeThroughTheAuthenticationTemplate_AndVerifyMarksThePhoneVerified()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var rig = new OtpRig(world);

        var sent = await rig.SendAsync(world.Merchant.Id); // phone stored as 01022222222
        Assert.Equal(HttpStatusCode.OK, sent.StatusCode);
        Assert.Equal(new SendWhatsappOtpResponse(600, 60), sent.Data);

        var (phone, template, language, code) = Assert.Single(rig.Gateway.Templates);
        Assert.Equal("201022222222", phone);
        Assert.Equal("jadded_otp", template);
        Assert.Equal("ar", language);
        Assert.Matches("^[0-9]{6}$", code);

        var stored = await db.OtpCodes.SingleAsync();
        Assert.Equal((OtpChannels.Whatsapp, OtpPurposes.VerifyWhatsappPhone), (stored.Channel, stored.Purpose));
        Assert.Equal(world.Now.AddMinutes(10), stored.ExpiresAt);
        Assert.NotEqual(code, stored.CodeHash);
        Assert.DoesNotContain(code, stored.CodeHash, StringComparison.Ordinal);

        var verified = await rig.VerifyAsync(world.Merchant.Id, $" {code} ");
        Assert.Equal(HttpStatusCode.OK, verified.StatusCode);
        Assert.True(verified.Data!.IsPhoneVerified);
        Assert.True(world.Merchant.IsPhoneVerified);

        // The code is single-use, and a verified phone needs no new code.
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await rig.VerifyAsync(world.Merchant.Id, code)).ErrorCode);
        var again = await rig.SendAsync(world.Merchant.Id);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(ApiErrorCodes.PhoneAlreadyVerified, again.ErrorCode);
    }

    [Fact]
    public async Task Send_RequiresAPhone_EnforcesTheCooldownAndHourlyLimit_AndAResendVoidsTheOldCode()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var rig = new OtpRig(world);

        world.Buyer.PhoneNumber = null;
        await db.SaveChangesAsync();
        var noPhone = await rig.SendAsync(world.Buyer.Id);
        Assert.Equal(HttpStatusCode.Forbidden, noPhone.StatusCode);
        Assert.Equal(ApiErrorCodes.ProfilePhoneRequired, noPhone.ErrorCode);

        var me = world.Individual.Id;
        Assert.True((await rig.SendAsync(me)).Succeeded);
        var firstCode = rig.Gateway.Templates[0].Code;

        world.Clock.Advance(TimeSpan.FromSeconds(30));
        var tooSoon = await rig.SendAsync(me);
        Assert.Equal(HttpStatusCode.TooManyRequests, tooSoon.StatusCode);
        Assert.Equal(ApiErrorCodes.OtpRateLimited, tooSoon.ErrorCode);

        world.Clock.Advance(TimeSpan.FromSeconds(31));
        Assert.True((await rig.SendAsync(me)).Succeeded);
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await rig.VerifyAsync(me, firstCode)).ErrorCode);
        Assert.False(world.Individual.IsPhoneVerified);

        for (var i = 0; i < 3; i++)
        {
            world.Clock.Advance(TimeSpan.FromSeconds(61));
            Assert.True((await rig.SendAsync(me)).Succeeded);
        }

        // Five sends inside the hour: the sixth waits even though the 60 s cooldown passed.
        world.Clock.Advance(TimeSpan.FromSeconds(61));
        var hourly = await rig.SendAsync(me);
        Assert.Equal(HttpStatusCode.TooManyRequests, hourly.StatusCode);
        Assert.Equal(5, rig.Gateway.Templates.Count);

        world.Clock.Advance(TimeSpan.FromHours(1));
        Assert.True((await rig.SendAsync(me)).Succeeded);
        Assert.True((await rig.VerifyAsync(me, rig.Gateway.Templates[^1].Code)).Succeeded);
    }

    [Fact]
    public async Task Verify_RejectsWrongExpiredAndStaleCodes_AndLocksAfterFiveAttempts()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var rig = new OtpRig(world);
        var me = world.Individual.Id;

        var nothingSent = await rig.VerifyAsync(me, "123456");
        Assert.Equal(HttpStatusCode.BadRequest, nothingSent.StatusCode);
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, nothingSent.ErrorCode);

        await rig.SendAsync(me);
        var code = rig.Gateway.Templates[0].Code;
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await rig.VerifyAsync(me, "12ab")).ErrorCode);
        Assert.Equal(0, (await db.OtpCodes.SingleAsync()).AttemptCount);

        for (var i = 0; i < 5; i++)
        {
            Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await rig.VerifyAsync(me, WrongCode(code))).ErrorCode);
        }

        Assert.Equal(5, (await db.OtpCodes.SingleAsync()).AttemptCount);
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await rig.VerifyAsync(me, code)).ErrorCode);
        Assert.False(world.Individual.IsPhoneVerified);

        // Expiry after 10 minutes.
        world.Clock.Advance(TimeSpan.FromMinutes(2));
        await rig.SendAsync(me);
        world.Clock.Advance(TimeSpan.FromMinutes(10).Add(TimeSpan.FromSeconds(1)));
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await rig.VerifyAsync(me, rig.Gateway.Templates[^1].Code)).ErrorCode);

        // A code sent to the old number does not verify a new one.
        await rig.SendAsync(me);
        world.Individual.PhoneNumber = "+201099999999";
        await db.SaveChangesAsync();
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await rig.VerifyAsync(me, rig.Gateway.Templates[^1].Code)).ErrorCode);
        Assert.False(world.Individual.IsPhoneVerified);
    }

    [Fact]
    public async Task Send_WithoutWhatsappConfig_Is503InProduction_AndLogsTheCodeInDevelopment()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var me = world.Individual.Id;

        var production = new OtpRig(world, configured: false);
        var unavailable = await production.SendAsync(me);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, unavailable.StatusCode);
        Assert.Equal(ApiErrorCodes.WhatsappOtpUnavailable, unavailable.ErrorCode);
        Assert.Empty(await db.OtpCodes.ToListAsync());

        // Meta refused the template: 503, and the failed attempt does not start the cooldown.
        var failing = new OtpRig(world);
        failing.Gateway.Succeeds = false;
        Assert.Equal(ApiErrorCodes.WhatsappOtpUnavailable, (await failing.SendAsync(me)).ErrorCode);
        Assert.Empty(await db.OtpCodes.ToListAsync());

        var development = new OtpRig(world, configured: false, environment: "development");
        var logged = await development.SendAsync(me);
        Assert.Equal(HttpStatusCode.OK, logged.StatusCode);
        Assert.Empty(development.Gateway.Templates);
        Assert.Single(await db.OtpCodes.ToListAsync());
    }

    [Fact]
    public async Task CreateListing_WhenTheFlagIsOn_NeedsAVerifiedPhone()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var me = world.Individual.Id;
        var settings = new FakeAppSettingsStore();

        // Flag off (the default): an unverified phone is enough.
        Assert.True((await EffectivePlanAndActivationTests.CreateListing(world, world.Merchant.Id, settings)
            .Handle(EffectivePlanAndActivationTests.ListingRequest(world, world.Merchant.Id), CancellationToken.None)).Succeeded);

        settings.With(SubscriptionSettingKeys.RequireWhatsAppOtpOnFirstListing, true);
        var handler = EffectivePlanAndActivationTests.CreateListing(world, me, settings);
        var blocked = await handler.Handle(EffectivePlanAndActivationTests.ListingRequest(world, me), CancellationToken.None);
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Equal(ApiErrorCodes.PhoneVerificationRequired, blocked.ErrorCode);
        Assert.Empty(await db.Listings.Where(l => l.SellerId == me).ToListAsync());

        // Clients send X-Idempotency-Key; a refusal is never stored against it, so retrying the
        // same key after verifying the phone runs the handler again instead of replaying the 403.
        Assert.Equal("X-Idempotency-Key", Jadded.Application.Common.Behaviors.IIdempotentRequest.IdempotencyKeyHeader);
        Assert.False(Jadded.Application.Common.Behaviors.IdempotencyResponses.ShouldCache(blocked, out _));

        var rig = new OtpRig(world);
        await rig.SendAsync(me);
        await rig.VerifyAsync(me, rig.Gateway.Templates[0].Code);
        Assert.True((await handler.Handle(EffectivePlanAndActivationTests.ListingRequest(world, me), CancellationToken.None)).Succeeded);

        // No phone at all is still reported as the missing phone, not as missing verification.
        world.Buyer.PhoneNumber = null;
        await db.SaveChangesAsync();
        var noPhone = await EffectivePlanAndActivationTests.CreateListing(world, world.Buyer.Id, settings)
            .Handle(EffectivePlanAndActivationTests.ListingRequest(world, world.Buyer.Id), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.ProfilePhoneRequired, noPhone.ErrorCode);
    }

    private static Task<Response<MediatR.Unit>> RegisterAsync(DiscoveryWorld world, Guid userId, string? token, string? platform) =>
        new RegisterPushTokenHandler(world.Db, new DiscoveryTestUser(userId), world.Clock)
            .Handle(new RegisterPushTokenRequest(token, platform), CancellationToken.None);

    private static Task<Response<MediatR.Unit>> RemoveAsync(DiscoveryWorld world, Guid userId, string? token) =>
        new RemovePushTokenHandler(world.Db, new DiscoveryTestUser(userId))
            .Handle(new RemovePushTokenRequest(token), CancellationToken.None);

    [Fact]
    public async Task PushToken_UpsertsByToken_MovesToTheSignedInUser_AndDeleteIsIdempotent()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        const string token = "ExponentPushToken[abc]";

        var created = await RegisterAsync(world, world.Individual.Id, $" {token} ", "IOS");
        Assert.Equal(HttpStatusCode.NoContent, created.StatusCode);
        var row = await db.DevicePushTokens.SingleAsync();
        Assert.Equal((world.Individual.Id, token, PushPlatforms.Ios, world.Now), (row.UserId, row.Token, row.Platform, row.LastSeenAt));

        world.Clock.Advance(TimeSpan.FromDays(1));
        Assert.Equal(HttpStatusCode.NoContent, (await RegisterAsync(world, world.Individual.Id, token, "ios")).StatusCode);
        Assert.Equal(world.Now, (await db.DevicePushTokens.SingleAsync()).LastSeenAt);

        // Someone else signs in on the same phone.
        await RegisterAsync(world, world.Merchant.Id, token, "android");
        row = await db.DevicePushTokens.SingleAsync();
        Assert.Equal((world.Merchant.Id, PushPlatforms.Android), (row.UserId, row.Platform));

        foreach (var (badToken, badPlatform) in new[] { ("", "ios"), (token, "windows"), (new string('x', 256), "ios"), (token, null as string) })
        {
            var invalid = await RegisterAsync(world, world.Merchant.Id, badToken, badPlatform);
            Assert.Equal(HttpStatusCode.UnprocessableEntity, invalid.StatusCode);
            Assert.Equal(ApiErrorCodes.ValidationError, invalid.ErrorCode);
        }

        // Deleting a token that belongs to another user (or does not exist) changes nothing.
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(world, world.Individual.Id, token)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(world, world.Merchant.Id, "ExponentPushToken[nope]")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(world, world.Merchant.Id, null)).StatusCode);
        Assert.Single(await db.DevicePushTokens.ToListAsync());

        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(world, world.Merchant.Id, token)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(world, world.Merchant.Id, token)).StatusCode);
        Assert.Empty(await db.DevicePushTokens.ToListAsync());
    }

    [Fact]
    public async Task DeletingOrBanningAnAccount_RemovesItsPushTokens()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        await RegisterAsync(world, world.Individual.Id, "ExponentPushToken[deleted]", "ios");
        await RegisterAsync(world, world.Merchant.Id, "ExponentPushToken[banned]", "android");
        await RegisterAsync(world, world.Buyer.Id, "ExponentPushToken[kept]", "android");
        var admin = new User { Id = Guid.NewGuid(), FullName = "Admin", Email = "admin@jadded.eg", Role = UserRoles.Admin, IsActive = true, IsEmailVerified = true };
        db.Users.Add(admin);
        await db.SaveChangesAsync();

        var deleted = await new DeleteMyAccountHandler(db, new DiscoveryTestUser(world.Individual.Id), new NoOpTokenState(), new Jadded.Tests.Unit.Subscriptions.FakeFileStorage(), world.Clock, Microsoft.Extensions.Logging.Abstractions.NullLogger<DeleteMyAccountHandler>.Instance)
            .Handle(new DeleteMyAccountRequest(), CancellationToken.None);
        Assert.True(deleted.Succeeded);

        var banned = await new BanUserHandler(
                db,
                new DiscoveryTestUser(admin.Id),
                new NoOpTokenState(),
                new RecordingEmailSender(),
                Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db),
                world.Clock,
                NullLogger<BanUserHandler>.Instance)
            .Handle(new BanUserRequest(world.Merchant.Id, "Repeated fraud reports"), CancellationToken.None);
        Assert.True(banned.Succeeded);

        Assert.Equal("ExponentPushToken[kept]", (await db.DevicePushTokens.SingleAsync()).Token);
    }

    private sealed class NoOpTokenState : IAccessTokenStateCheck
    {
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(AccessTokenState.Active);
        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);
        public void InvalidateUser(Guid userId) { }
    }
}
