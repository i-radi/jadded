using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Listings;
using Jadded.Application.Integrations;
using Jadded.Application.Notifications;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Listings;

/// <summary>STORY-049: listing notifications in the recipient's stored language.</summary>
public sealed class ListingNotificationTests
{
    [Theory]
    [InlineData("approved", "ar", "إعلانك اتنشر ✅")]
    [InlineData("approved", "en", "Your listing is live ✅")]
    [InlineData("needs_revision", "ar", "إعلانك محتاج تعديل")]
    [InlineData("needs_revision", "en", "Your listing needs a change")]
    [InlineData("rejected", "ar", "إعلانك اترفض")]
    [InlineData("rejected", "en", "Your listing was rejected")]
    [InlineData("suspended", "ar", "إعلانك متوقف مؤقتًا للمراجعة")]
    [InlineData("suspended", "en", "Your listing is paused for review")]
    [InlineData("expiring", "ar", "إعلانك هينتهي خلال 3 أيام")]
    [InlineData("expiring", "en", "Your listing expires in 3 days")]
    [InlineData("expired", "ar", "إعلانك انتهى — جدِّده مجانًا")]
    [InlineData("expired", "en", "Your listing expired — renew it for free")]
    public async Task EveryEvent_SendsPushAndEmail_InTheSellersLanguage(string pushEvent, string language, string title)
    {
        await using var kit = await Kit.CreateAsync(pushEvent, language);

        await kit.NotifyAsync(pushEvent);

        var push = Assert.Single(kit.Push.Sent);
        Assert.Equal(title, push.Title);
        Assert.Equal("Fridge", push.Body);
        Assert.Equal(
            new Dictionary<string, string> { ["type"] = "listing", ["event"] = pushEvent, ["listingId"] = kit.Listing.Id.ToString() },
            push.Data);
        var email = Assert.Single(kit.Email.Sent);
        Assert.Equal(kit.Seller.Email, email.To);
        Assert.Equal(title, email.Subject);
        Assert.Contains($"lang=\"{language}\"", email.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("Fridge", email.TextBody, StringComparison.Ordinal);
        Assert.Equal(
            pushEvent == "approved",
            email.TextBody.Contains($"https://web.example/listings/{kit.Listing.Id}", StringComparison.Ordinal));
        if (pushEvent is "needs_revision" or "rejected")
        {
            Assert.Contains("<the note>", email.TextBody, StringComparison.Ordinal);
            Assert.Contains("&lt;the note&gt;", email.HtmlBody, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task WithoutDeviceTokens_OnlyTheEmailIsSent()
    {
        await using var kit = await Kit.CreateAsync("approved", withToken: false);

        await kit.NotifyAsync("approved");

        Assert.Empty(kit.Push.Sent);
        Assert.Single(kit.Email.Sent);
    }

    [Fact]
    public async Task AFailingChannel_NeverBlocksTheOther()
    {
        await using var pushDown = await Kit.CreateAsync("approved");
        pushDown.PushOverride = new ThrowingPush();
        await pushDown.NotifyAsync("approved");
        Assert.Single(pushDown.Email.Sent);

        await using var mailDown = await Kit.CreateAsync("approved");
        mailDown.EmailOverride = new ThrowingEmail();
        await mailDown.NotifyAsync("approved");
        Assert.Single(mailDown.Push.Sent);
    }

    [Fact]
    public async Task TokensTheProviderRejects_AreRemoved()
    {
        await using var kit = await Kit.CreateAsync("approved");
        kit.Push.InvalidTokens.Add(Kit.Token);

        await kit.NotifyAsync("approved");

        Assert.Empty(await kit.Db.DevicePushTokens.ToListAsync());
    }

    [Theory]
    [InlineData("banned")]
    [InlineData("inactive")]
    [InlineData("deleted")]
    [InlineData("listing-deleted")]
    public async Task NothingIsSent_ForAnUnreachableSellerOrADeletedListing(string reason)
    {
        await using var kit = await Kit.CreateAsync("approved");
        kit.Seller.IsBanned = reason == "banned";
        kit.Seller.IsActive = reason != "inactive";
        kit.Seller.IsDeleted = reason == "deleted";
        kit.Listing.IsDeleted = reason == "listing-deleted";
        await kit.Db.SaveChangesAsync();

        await kit.NotifyAsync("approved");

        Assert.Empty(kit.Push.Sent);
        Assert.Empty(kit.Email.Sent);
    }

    [Theory]
    [InlineData("expired")]
    [InlineData("expiring")]
    public async Task ExpiryMessages_AreDropped_WhenTheListingChangedInTheMeantime(string pushEvent)
    {
        await using var kit = await Kit.CreateAsync(pushEvent);
        kit.Listing.Status = pushEvent == "expired" ? ListingStatuses.Approved : ListingStatuses.Sold;
        await kit.Db.SaveChangesAsync();

        await kit.NotifyAsync(pushEvent);

        Assert.Empty(kit.Push.Sent);
        Assert.Empty(kit.Email.Sent);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task InsideATransactionalRequest_SendsOnlyAfterSuccess(bool succeeds)
    {
        await using var kit = await Kit.CreateAsync("approved");
        var behavior = new TransactionalBehavior<Probe, bool>(
            kit.Db,
            new EfPersistenceOperations(kit.Db),
            kit.PostCommit,
            null!,
            new IdempotencyCompletion(),
            NullLogger<TransactionalBehavior<Probe, bool>>.Instance);

        async Task<bool> Run() => await behavior.Handle(
            new Probe(),
            async _ =>
            {
                await kit.NotifyAsync("approved");
                Assert.Empty(kit.Email.Sent);
                Assert.Empty(kit.Push.Sent);
                return succeeds ? true : throw new InvalidOperationException("rolled back");
            },
            CancellationToken.None);

        if (succeeds)
        {
            await Run();
        }
        else
        {
            await Assert.ThrowsAsync<InvalidOperationException>(Run);
        }

        Assert.Equal(succeeds ? 1 : 0, kit.Email.Sent.Count);
        Assert.Equal(succeeds ? 1 : 0, kit.Push.Sent.Count);
    }

    [Fact]
    public async Task ALongTitle_IsTruncatedInThePushBody()
    {
        await using var kit = await Kit.CreateAsync("approved");

        await kit.Dispatcher.NotifyListingApprovedAsync(kit.Seller.Id, kit.Listing.Id, new string('a', 200), CancellationToken.None);

        var body = Assert.Single(kit.Push.Sent).Body;
        Assert.Equal(ListingNotificationDispatcher.PushTitleMaxLength, body.Length);
        Assert.EndsWith("…", body, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(null, "en", "en")]
    [InlineData("ar-EG", "en", "ar-EG")]
    public async Task RequestedCodes_UseTheScreenLanguage_ThenTheStoredOne(string? header, string stored, string expected)
    {
        await using var kit = await Kit.CreateAsync("approved", stored);
        var email = new CodeLanguageEmail();
        var service = new EmailOtpService(kit.Db, email, new FakeHeaderAccessor(header), TimeProvider.System);

        await service.SendOtpEmailAsync(kit.Seller, OtpPurposes.ResetPassword, "123456", CancellationToken.None);

        Assert.Equal(expected, email.Language);
    }

    [Fact]
    public async Task PasswordChangedNotice_UsesTheStoredLanguage()
    {
        await using var kit = await Kit.CreateAsync("approved", "en");

        await new PasswordChangedNotifier(kit.Db, kit.Email, NullLogger<PasswordChangedNotifier>.Instance)
            .TrySendAsync(kit.Seller.Id, kit.Seller.Email, CancellationToken.None);

        Assert.Equal("Your Jadded password was changed", Assert.Single(kit.Email.Sent).Subject);
    }

    [Theory]
    [InlineData(null, "ar")]
    [InlineData("", "ar")]
    [InlineData("fr-FR", "ar")]
    [InlineData("ar-EG,en;q=0.8", "ar")]
    [InlineData(" EN-us", "en")]
    public void AcceptLanguage_MapsToAStoredLanguage(string? header, string expected) =>
        Assert.Equal(expected, UserLanguageLookup.FromAcceptLanguage(header));

    private sealed record Probe : MediatR.IRequest<bool>, ITransactionalRequest;

    private sealed class Kit : IAsyncDisposable
    {
        public const string Token = "ExponentPushToken[seller]";

        public required ApplicationDBContext Db { get; init; }
        public required User Seller { get; init; }
        public required Listing Listing { get; init; }
        public RecordingEmailSender Email { get; } = new();
        public FakePushSender Push { get; } = new();
        public IEmailSender? EmailOverride { get; set; }
        public IPushSender? PushOverride { get; set; }
        public PostCommitActions PostCommit { get; } = new(NullLogger<PostCommitActions>.Instance);

        public ListingNotificationDispatcher Dispatcher => new(
            Db,
            EmailOverride ?? Email,
            PushOverride ?? Push,
            PostCommit,
            Options.Create(new PublicWebOptions { BaseUrl = "https://web.example/" }),
            NullLogger<ListingNotificationDispatcher>.Instance);

        public static async Task<Kit> CreateAsync(string pushEvent, string language = "ar", bool withToken = true)
        {
            var db = new ApplicationDBContext(new DbContextOptionsBuilder<ApplicationDBContext>()
                .UseInMemoryDatabase($"listing-notify-{Guid.NewGuid():N}")
                .Options);
            var seller = new User { Id = Guid.NewGuid(), FullName = "Seller", Email = "seller@jadded.eg", PreferredLanguage = language };
            var listing = new Listing
            {
                Id = Guid.NewGuid(),
                SellerId = seller.Id,
                Title = "Fridge",
                Status = pushEvent == "expired" ? ListingStatuses.Expired : ListingStatuses.Approved,
            };
            db.Users.Add(seller);
            db.Listings.Add(listing);
            if (withToken)
            {
                db.DevicePushTokens.Add(new DevicePushToken { Id = Guid.NewGuid(), UserId = seller.Id, Token = Token, Platform = PushPlatforms.Android });
            }

            await db.SaveChangesAsync();
            return new Kit { Db = db, Seller = seller, Listing = listing };
        }

        public Task NotifyAsync(string pushEvent)
        {
            var (s, l, t, ct) = (Seller.Id, Listing.Id, Listing.Title, CancellationToken.None);
            return pushEvent switch
            {
                "approved" => Dispatcher.NotifyListingApprovedAsync(s, l, t, ct),
                "needs_revision" => Dispatcher.NotifyListingNeedsRevisionAsync(s, l, t, "<the note>", ct),
                "rejected" => Dispatcher.NotifyListingRejectedAsync(s, l, t, "<the note>", ct),
                "suspended" => Dispatcher.NotifyListingSuspendedByReportsAsync(s, l, t, 3, ct),
                "expiring" => Dispatcher.NotifyListingExpiringAsync(s, l, t, DateTime.UtcNow.AddDays(3), ct),
                _ => Dispatcher.NotifyListingExpiredAsync(s, l, t, ct),
            };
        }

        public ValueTask DisposeAsync() => Db.DisposeAsync();
    }

    private sealed class ThrowingPush : IPushSender
    {
        public Task<IReadOnlyCollection<string>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken ct = default) =>
            throw new TaskCanceledException("push timed out");
    }

    private sealed class ThrowingEmail : IEmailSender
    {
        public Task SendAsync(EmailMessage message, CancellationToken ct = default) => throw new InvalidOperationException("smtp down");

        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) =>
            Task.CompletedTask;
    }

    private sealed class CodeLanguageEmail : IEmailSender
    {
        public string? Language { get; private set; }

        public Task SendAsync(EmailMessage message, CancellationToken ct = default) => Task.CompletedTask;

        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default)
        {
            Language = language;
            return Task.CompletedTask;
        }
    }
}
