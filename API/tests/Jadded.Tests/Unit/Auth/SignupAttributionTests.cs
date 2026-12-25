using Jadded.Application.Features.Config;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Auth;
using Jadded.Domain.Users;
using Jadded.Infrastructure.Security;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Auth;

public sealed class SignupAttributionTests
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    private static ColumnFilterRule Contains(string field, string value) =>
        new() { Field = field, Operator = "contains", Value = value };

    private static User Apply(SignupAttribution attribution)
    {
        var user = new User();
        var method = typeof(SignupAttribution).GetMethod("ApplyTo", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)!;
        method.Invoke(attribution, [user]);
        return user;
    }

    [Theory]
    [InlineData("\"facebook\"")]
    [InlineData("42")]
    [InlineData("[1,2]")]
    [InlineData("null")]
    public void WrongShape_IsIgnored_NotAnError(string attribution)
    {
        var request = JsonSerializer.Deserialize<GoogleOAuthLoginRequest>($"{{\"idToken\":\"t\",\"attribution\":{attribution}}}", Web)!;

        Assert.Null(request.Attribution);
        Assert.Equal("t", request.IdToken);
    }

    [Fact]
    public void WrongFieldTypes_DropOnlyThoseFields()
    {
        var request = JsonSerializer.Deserialize<RegisterRequest>(
            """{"email":"a@b.eg","attribution":{"utmSource":"fb","utmMedium":5,"utmCampaign":{"a":1},"utmContent":"\ud800"}}""", Web)!;

        Assert.Equal(new SignupAttribution(UtmSource: "fb"), request.Attribution);
    }

    [Fact]
    public void Values_AreTrimmed_StrippedOfControlCharacters_AndTruncated()
    {
        var user = Apply(new SignupAttribution(
            UtmSource: "  face\u0000bo\nok  ",
            UtmMedium: "   ",
            UtmCampaign: new string('a', 250),
            UtmContent: new string('a', 199) + "😀",
            LandingPath: "/" + new string('p', 400)));

        Assert.Equal("facebook", user.SignupUtmSource);
        Assert.Null(user.SignupUtmMedium);
        Assert.Equal(200, user.SignupUtmCampaign!.Length);
        Assert.Equal(199, user.SignupUtmContent!.Length);
        Assert.Equal(300, user.SignupLandingPath!.Length);
    }

    [Theory]
    [InlineData("www.google.com", "www.google.com")]
    [InlineData("https://l.facebook.com/l.php?u=x@y.com", "l.facebook.com")]
    [InlineData("user:secret@example.com:8080/path?q=1", "example.com")]
    [InlineData("not a host", null)]
    public void Referrer_KeepsTheHostOnly(string value, string? expected) =>
        Assert.Equal(expected, Apply(new SignupAttribution(ReferrerHost: value)).SignupReferrerHost);

    [Theory]
    [InlineData("/listings/abc?email=a@b.eg#x", "/listings/abc")]
    [InlineData("https://jadded.eg/sell?token=1", "/sell")]
    [InlineData("sell", null)]
    [InlineData("//evil.example/x", null)]
    public void LandingPath_KeepsThePathOnly(string value, string? expected) =>
        Assert.Equal(expected, Apply(new SignupAttribution(LandingPath: value)).SignupLandingPath);

    [Fact]
    public async Task Registration_StoresFirstTouch_AndReRegisteringAnUnverifiedAccountKeepsIt()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = new ApplicationDBContext(new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"attribution-{Guid.NewGuid():N}")
            .Options);
        var header = new FakeHeaderAccessor();
        var register = new RegisterHandler(
            db, new PasswordHasherService(), new EmailOtpService(db, new RecordingEmailSender(), header, clock), header, clock);
        Task Register(string source) => register.Handle(
            new RegisterRequest("Ali", "ali@jadded.eg", "StrongPass123!", "01012345678", Attribution: new SignupAttribution(source), AcceptedTermsVersion: LegalDocuments.CurrentVersion),
            CancellationToken.None);

        await Register("facebook");
        clock.Advance(TimeSpan.FromMinutes(5));
        await Register("google");

        Assert.Equal("facebook", (await db.Users.SingleAsync()).SignupUtmSource);
    }

    [Fact]
    public async Task AdminList_ExposesTheValues_AndFiltersBySourceAndCampaign()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Individual.SignupUtmSource = "facebook";
        world.Individual.SignupUtmCampaign = "launch";
        world.Individual.SignupLandingPath = "/sell";
        world.Merchant.SignupUtmSource = "facebook";
        world.Merchant.SignupUtmCampaign = "ramadan";
        await db.SaveChangesAsync();
        var handler = new ListAdminUsersPagedHandler(db, SubscriptionTestKit.Resolver(db, new FakeAppSettingsStore(), world.Clock), world.Clock);

        async Task<IReadOnlyList<AdminUserSummaryDto>> List(params ColumnFilterRule[] filters) =>
            (await handler.Handle(new ListAdminUsersPagedRequest(1, 20, null, null, null, filters), CancellationToken.None)).Data!.Items;

        Assert.Equal(2, (await List(Contains("utmSource", "face"))).Count);
        var one = Assert.Single(await List(
            Contains("utmSource", "face"),
            Contains("utmCampaign", "laun")));
        Assert.Equal(("facebook", "launch", "/sell"), (one.SignupUtmSource, one.SignupUtmCampaign, one.SignupLandingPath));
    }
}
