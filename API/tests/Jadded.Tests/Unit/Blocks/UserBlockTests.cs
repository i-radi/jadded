using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Blocks;
using Jadded.Application.Features.Favorites;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Security;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Blocks;

public sealed class UserBlockTests
{
    private static Task<Jadded.Application.Common.Bases.Response<BlockStatusDto>> BlockAsync(DiscoveryWorld world, User blocker, Guid target) =>
        new BlockUserHandler(world.Db, new DiscoveryTestUser(blocker.Id), new NoLock(), world.Clock)
            .Handle(new BlockUserRequest(target), CancellationToken.None);

    private static Task<Jadded.Application.Common.Bases.Response<MediatR.Unit>> UnblockAsync(DiscoveryWorld world, User blocker, Guid target) =>
        new UnblockUserHandler(world.Db, new DiscoveryTestUser(blocker.Id), new NoLock(), world.Clock)
            .Handle(new UnblockUserRequest(target), CancellationToken.None);

    [Fact]
    public async Task Block_IsIdempotent_Audited_AndListedNewestFirst()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;

        Assert.True((await BlockAsync(world, world.Buyer, world.Individual.Id)).Succeeded);
        Assert.True((await BlockAsync(world, world.Buyer, world.Individual.Id)).Succeeded);
        world.Clock.Advance(TimeSpan.FromMinutes(1));
        Assert.True((await BlockAsync(world, world.Buyer, world.Merchant.Id)).Succeeded);
        Assert.True((await BlockAsync(world, world.Buyer, world.BannedSeller.Id)).Succeeded);

        var list = await new ListBlockedUsersHandler(db, new DiscoveryTestUser(world.Buyer.Id))
            .Handle(new ListBlockedUsersRequest(PageSize: 50), CancellationToken.None);

        Assert.Equal(3, list.Data!.TotalCount);
        Assert.Contains(list.Data.Items.Take(2), x => x.DisplayName == "Smouha Showroom");
        Assert.Equal("Individual Seller", list.Data.Items[2].DisplayName);
        Assert.Equal(3, await db.AuditLogs.CountAsync(a => a.Action == "USER_BLOCKED"));

        Assert.Equal(HttpStatusCode.NoContent, (await UnblockAsync(world, world.Buyer, world.Individual.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await UnblockAsync(world, world.Buyer, world.Individual.Id)).StatusCode);
        Assert.Equal(1, await db.AuditLogs.CountAsync(a => a.Action == "USER_UNBLOCKED"));
        Assert.Equal(2, await db.UserBlocks.CountAsync());
    }

    [Fact]
    public async Task Block_RefusesSelfAdminUnknownDeletedAndTheLimit()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Merchant.Role = UserRoles.Admin;
        world.ProSeller.IsDeleted = true;
        await db.SaveChangesAsync();

        Assert.Equal(ApiErrorCodes.CannotBlockSelf, (await BlockAsync(world, world.Buyer, world.Buyer.Id)).ErrorCode);
        Assert.Equal(ApiErrorCodes.CannotBlockAdmin, (await BlockAsync(world, world.Buyer, world.Merchant.Id)).ErrorCode);
        Assert.Equal(ApiErrorCodes.UserNotFound, (await BlockAsync(world, world.Buyer, world.ProSeller.Id)).ErrorCode);
        Assert.Equal(ApiErrorCodes.UserNotFound, (await BlockAsync(world, world.Buyer, Guid.NewGuid())).ErrorCode);

        db.UserBlocks.AddRange(Enumerable.Range(0, BlockUserHandler.MaxBlocks)
            .Select(_ => new UserBlock { BlockerId = world.Buyer.Id, BlockedId = Guid.NewGuid() }));
        await db.SaveChangesAsync();

        var full = await BlockAsync(world, world.Buyer, world.Individual.Id);
        Assert.Equal(HttpStatusCode.Conflict, full.StatusCode);
        Assert.Equal(ApiErrorCodes.BlockLimitReached, full.ErrorCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("Fridge")]
    public async Task Block_HidesTheSellerFromFeedSearchAndFavorites_OnlyForTheBlocker(string? search)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var hidden = world.AddListing(world.Individual, world.Smouha, "Fridge one");
        world.AddListing(world.Merchant, world.Smouha, "Fridge two");
        db.ListingFavorites.Add(new ListingFavorite { UserId = world.Buyer.Id, ListingId = hidden.Id, CreatedAt = world.Now });
        await db.SaveChangesAsync();
        await BlockAsync(world, world.Buyer, world.Individual.Id);

        async Task<PagedResult<PublicListingSummaryDto>> FeedAsync(Guid viewer) =>
            (await new ListPublicListingsHandler(db, new DiscoveryTestUser(viewer), SubscriptionTestKit.PaidSettings(), world.Clock)
                .Handle(new ListPublicListingsRequest(Search: search), CancellationToken.None)).Data!;
        async Task<PagedResult<PublicListingSummaryDto>> FavoritesAsync() =>
            (await new ListFavoriteListingsHandler(db, new DiscoveryTestUser(world.Buyer.Id), SubscriptionTestKit.PaidSettings(), world.Clock)
                .Handle(new ListFavoriteListingsRequest(), CancellationToken.None)).Data!;

        var mine = await FeedAsync(world.Buyer.Id);
        Assert.Equal(1, mine.TotalCount);
        Assert.Equal("Fridge two", Assert.Single(mine.Items).Title);
        Assert.Equal(0, (await FavoritesAsync()).TotalCount);
        Assert.Equal(2, (await FeedAsync(Guid.Empty)).TotalCount);
        Assert.Equal(2, (await FeedAsync(world.Individual.Id)).TotalCount);

        var add = await new AddFavoriteListingHandler(db, new DiscoveryTestUser(world.Buyer.Id), world.Clock)
            .Handle(new AddFavoriteListingRequest(hidden.Id), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.SellerBlockedByYou, add.ErrorCode);

        await UnblockAsync(world, world.Buyer, world.Individual.Id);
        Assert.Equal(1, (await FavoritesAsync()).TotalCount);
    }

    [Theory]
    [InlineData("buyer-blocked", HttpStatusCode.Conflict, ApiErrorCodes.SellerBlockedByYou, true)]
    [InlineData("seller-blocked", HttpStatusCode.Forbidden, ApiErrorCodes.UserBlocked, false)]
    [InlineData("none", HttpStatusCode.OK, null, false)]
    public async Task Block_DetailStaysPublic_AndContactIsRefusedBothWays(
        string direction, HttpStatusCode status, string? code, bool flagged)
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        var listing = world.AddListing(world.Individual, world.Smouha, "Fridge");
        await db.SaveChangesAsync();
        if (direction == "buyer-blocked")
        {
            await BlockAsync(world, world.Buyer, world.Individual.Id);
        }
        else if (direction == "seller-blocked")
        {
            await BlockAsync(world, world.Individual, world.Buyer.Id);
        }

        var buyer = new DiscoveryTestUser(world.Buyer.Id);
        var detail = await new GetPublicListingHandler(db, buyer, new EfPersistenceOperations(db), SubscriptionTestKit.PaidSettings(), world.Clock)
            .Handle(new GetPublicListingRequest(listing.Id), CancellationToken.None);
        var reveal = await new RevealListingContactHandler(
                db, buyer, new EfPersistenceOperations(db), Options.Create(new PublicWebOptions()), world.Clock)
            .Handle(new RevealListingContactRequest(listing.Id, ContactChannels.Phone), CancellationToken.None);

        Assert.True(detail.Succeeded);
        Assert.Equal(flagged, detail.Data!.IsSellerBlocked);
        Assert.Equal(status, reveal.StatusCode);
        if (code is not null)
        {
            Assert.Equal(code, reveal.ErrorCode);
            Assert.Equal(0, (await db.Listings.AsNoTracking().SingleAsync()).PhoneClickCount);
        }
    }

    [Fact]
    public async Task DeletingAnAccount_RemovesBlocksInBothDirections_AndRevokesAppleOnlyWhenAsked()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Buyer.PasswordHash = "hash";
        world.Individual.PasswordHash = "hash";
        await db.SaveChangesAsync();
        await BlockAsync(world, world.Buyer, world.Merchant.Id);
        await BlockAsync(world, world.ProSeller, world.Buyer.Id);
        await BlockAsync(world, world.ProSeller, world.Merchant.Id);
        var apple = new RecordingAppleRevoker();

        var first = await SecurityHandlers.DeleteAccount(db, world.Buyer.Id, world.Clock, apple: apple)
            .Handle(new DeleteMyAccountRequest("any", AppleAuthorizationCode: " code-1 "), CancellationToken.None);
        var second = await SecurityHandlers.DeleteAccount(db, world.Individual.Id, world.Clock, apple: apple)
            .Handle(new DeleteMyAccountRequest("any"), CancellationToken.None);

        Assert.True(first.Succeeded);
        Assert.True(second.Succeeded);
        var left = await db.UserBlocks.SingleAsync();
        Assert.Equal((world.ProSeller.Id, world.Merchant.Id), (left.BlockerId, left.BlockedId));
        Assert.Equal(("code-1", null), Assert.Single(apple.Calls));
    }
}
