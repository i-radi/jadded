using System.Net;
using System.Reflection;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Jadded.Api.Controllers;
using Jadded.Api.Http;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Listings;
using Jadded.Application.Files;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Persistence;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Discovery;
using Jadded.Tests.Unit.Subscriptions;
using Jadded.Tests.Unit.Security;

namespace Jadded.Tests.Unit.Auth;

public sealed class UserAvatarTests
{
    private static readonly byte[] JpegBytes = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46];
    private static readonly byte[] PngBytes = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D];
    private static readonly byte[] WebpBytes = [(byte)'R', (byte)'I', (byte)'F', (byte)'F', 0x24, 0x00, 0x00, 0x00, (byte)'W', (byte)'E', (byte)'B', (byte)'P'];
    private static readonly JsonSerializerOptions WebJson = new(JsonSerializerDefaults.Web);
    private static readonly FakeTimeProvider Clock = new(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));

    [Fact]
    public async Task Upload_ValidImage_SavesUnderUserPrefix_SetsFields_AndReturnsAvatarUrl()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db);
        var storage = new FakeFileStorage { PublicBaseUrl = "https://cdn.jadded.eg" };

        var res = await UploadAsync(db, storage, user.Id, JpegBytes);

        Assert.True(res.Succeeded);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var saved = await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id);
        Assert.NotNull(saved.AvatarStorageKey);
        Assert.Matches($"^avatars/{user.Id:N}/[a-f0-9]{{32}}\\.jpg$", saved.AvatarStorageKey);
        Assert.Equal($"https://cdn.jadded.eg/{saved.AvatarStorageKey}", saved.AvatarUrl);
        Assert.Equal(saved.AvatarUrl, res.Data!.AvatarUrl);
        Assert.Equal(JpegBytes, storage.Files[saved.AvatarStorageKey!]);

        var json = JsonSerializer.Serialize(res.Data, WebJson);
        Assert.Contains("\"avatarUrl\":\"https://cdn.jadded.eg/avatars/", json, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Upload_WithoutPublicBaseUrl_ReturnsRelativeApiPath_ForPngAndWebp()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db);
        var storage = new FakeFileStorage();

        var png = await UploadAsync(db, storage, user.Id, PngBytes);
        Assert.True(png.Succeeded);
        Assert.Matches($"^/api/auth/avatars/{user.Id:N}/[a-f0-9]{{32}}\\.png$", png.Data!.AvatarUrl);

        var webp = await UploadAsync(db, storage, user.Id, WebpBytes);
        Assert.True(webp.Succeeded);
        Assert.Matches($"^/api/auth/avatars/{user.Id:N}/[a-f0-9]{{32}}\\.webp$", webp.Data!.AvatarUrl);

        // The relative path's last two segments are exactly the storage key the streaming endpoint reads.
        var saved = await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id);
        Assert.Equal($"/api/auth/{saved.AvatarStorageKey}", saved.AvatarUrl);
    }

    [Fact]
    public async Task Upload_Replacing_DeletesThePreviousObject()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db);
        var storage = new FakeFileStorage();

        await UploadAsync(db, storage, user.Id, JpegBytes);
        var firstKey = (await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id)).AvatarStorageKey!;

        var second = await UploadAsync(db, storage, user.Id, PngBytes);
        var secondKey = (await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id)).AvatarStorageKey!;

        Assert.True(second.Succeeded);
        Assert.NotEqual(firstKey, secondKey);
        Assert.False(storage.Files.ContainsKey(firstKey));
        Assert.Equal([secondKey], storage.Files.Keys.ToList());
    }

    [Fact]
    public async Task Upload_WhenDeletingThePreviousObjectFails_StillSucceeds()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db, u =>
        {
            u.AvatarStorageKey = $"avatars/{u.Id:N}/{Guid.NewGuid():N}.jpg";
            u.AvatarUrl = "https://cdn.jadded.eg/old.jpg";
        });
        var storage = new DeleteFailingFileStorage();

        var res = await UploadAsync(db, storage, user.Id, JpegBytes);

        Assert.True(res.Succeeded);
        Assert.Equal(1, storage.DeleteAttempts);
        var saved = await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id);
        Assert.Equal(storage.SavedKeys.Single(), saved.AvatarStorageKey);
    }

    [Fact]
    public async Task Upload_NonImageBytesOrMissingFile_Returns422InvalidFileType_AndStoresNothing()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db);
        var storage = new FakeFileStorage();

        var spoof = await UploadAsync(db, storage, user.Id, Encoding.UTF8.GetBytes("<script>alert('xss')</script>"));
        Assert.False(spoof.Succeeded);
        Assert.Equal((HttpStatusCode)422, spoof.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidFileType, spoof.ErrorCode);

        var missing = await Handler(db, storage, user.Id).Handle(new UploadUserAvatarRequest(null, 0), CancellationToken.None);
        Assert.False(missing.Succeeded);
        Assert.Equal((HttpStatusCode)422, missing.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidFileType, missing.ErrorCode);

        Assert.Empty(storage.Files);
        Assert.Null((await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id)).AvatarUrl);
    }

    [Fact]
    public async Task Upload_EmptyOrOver5Mb_Returns422FileTooLarge_AndStoresNothing()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db);
        var storage = new FakeFileStorage();
        var handler = Handler(db, storage, user.Id);

        var empty = await handler.Handle(new UploadUserAvatarRequest(new MemoryStream([]), 0), CancellationToken.None);
        Assert.Equal((HttpStatusCode)422, empty.StatusCode);
        Assert.Equal(ApiErrorCodes.FileTooLarge, empty.ErrorCode);

        var declaredTooLarge = await handler.Handle(
            new UploadUserAvatarRequest(new MemoryStream(JpegBytes), UserAvatarStorage.MaxFileSizeBytes + 1),
            CancellationToken.None);
        Assert.Equal((HttpStatusCode)422, declaredTooLarge.StatusCode);
        Assert.Equal(ApiErrorCodes.FileTooLarge, declaredTooLarge.ErrorCode);

        // A declared length that understates the real content must not get past the limit either.
        var oversized = new byte[UserAvatarStorage.MaxFileSizeBytes + 1];
        JpegBytes.CopyTo(oversized, 0);
        var actualTooLarge = await handler.Handle(new UploadUserAvatarRequest(new MemoryStream(oversized), 10), CancellationToken.None);
        Assert.Equal((HttpStatusCode)422, actualTooLarge.StatusCode);
        Assert.Equal(ApiErrorCodes.FileTooLarge, actualTooLarge.ErrorCode);

        Assert.Empty(storage.Files);
    }

    [Fact]
    public async Task Upload_BannedOrUnknownUser_Returns403Or404()
    {
        await using var db = CreateInMemoryDb();
        var banned = await AddUserAsync(db, u => u.IsBanned = true);
        var storage = new FakeFileStorage();

        var bannedRes = await UploadAsync(db, storage, banned.Id, JpegBytes);
        Assert.Equal(HttpStatusCode.Forbidden, bannedRes.StatusCode);
        Assert.Equal(ApiErrorCodes.UserBanned, bannedRes.ErrorCode);

        var unknownRes = await UploadAsync(db, storage, Guid.NewGuid(), JpegBytes);
        Assert.Equal(HttpStatusCode.NotFound, unknownRes.StatusCode);
        Assert.Equal(ApiErrorCodes.UserNotFound, unknownRes.ErrorCode);

        Assert.Empty(storage.Files);
    }

    [Fact]
    public async Task Delete_ClearsBothFields_DeletesTheObject_AndIsIdempotent()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db);
        var storage = new FakeFileStorage();
        await UploadAsync(db, storage, user.Id, JpegBytes);
        Assert.Single(storage.Files);

        var handler = new DeleteUserAvatarHandler(db, new DiscoveryTestUser(user.Id), storage, Clock, NullLogger<DeleteUserAvatarHandler>.Instance);

        var first = await handler.Handle(new DeleteUserAvatarRequest(), CancellationToken.None);
        Assert.True(first.Succeeded);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Null(first.Data!.AvatarUrl);
        Assert.Empty(storage.Files);

        var saved = await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id);
        Assert.Null(saved.AvatarStorageKey);
        Assert.Null(saved.AvatarUrl);

        var second = await handler.Handle(new DeleteUserAvatarRequest(), CancellationToken.None);
        Assert.True(second.Succeeded);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.Null(second.Data!.AvatarUrl);
    }

    [Fact]
    public async Task Delete_WhenStorageDeleteFails_StillClearsFieldsAndSucceeds()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db, u =>
        {
            u.AvatarStorageKey = $"avatars/{u.Id:N}/{Guid.NewGuid():N}.jpg";
            u.AvatarUrl = "https://cdn.jadded.eg/old.jpg";
        });
        var storage = new DeleteFailingFileStorage();

        var res = await new DeleteUserAvatarHandler(db, new DiscoveryTestUser(user.Id), storage, Clock, NullLogger<DeleteUserAvatarHandler>.Instance)
            .Handle(new DeleteUserAvatarRequest(), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Equal(1, storage.DeleteAttempts);
        Assert.Null((await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id)).AvatarStorageKey);
    }

    [Fact]
    public async Task DeleteMyAccount_QueuesTheAvatarForPurge_AndNullsBothFields()
    {
        await using var db = CreateInMemoryDb();
        var user = await AddUserAsync(db, u => u.PasswordHash = "hash");
        var storage = new FakeFileStorage();
        await UploadAsync(db, storage, user.Id, JpegBytes);
        Assert.Single(storage.Files);

        var res = await SecurityHandlers.DeleteAccount(db, user.Id, Clock)
            .Handle(new DeleteMyAccountRequest("Password123!"), CancellationToken.None);

        Assert.True(res.Succeeded);
        Assert.Contains(db.PendingFileDeletions, x => x.IsPrefix && x.StorageKey == $"avatars/{user.Id:N}/");
        var deleted = await db.Users.IgnoreQueryFilters().AsNoTracking().SingleAsync(u => u.Id == user.Id);
        Assert.True(deleted.IsDeleted);
        Assert.Null(deleted.AvatarStorageKey);
        Assert.Null(deleted.AvatarUrl);
    }

    [Fact]
    public async Task ListingDetail_CarriesSellerAvatarUrl()
    {
        var world = await DiscoveryWorld.CreateAsync();
        await using var db = world.Db;
        world.Merchant.AvatarUrl = "https://cdn.jadded.eg/avatars/m/a.jpg";
        var withAvatar = world.AddListing(world.Merchant, world.Smouha, "Bosch Washer", 8200m, world.Washers);
        var withoutAvatar = world.AddListing(world.Individual, world.Smouha, "LG Fridge", 9000m, world.Fridges);
        await db.SaveChangesAsync();

        var handler = new GetPublicListingHandler(db, DiscoveryTestUser.Guest, new EfPersistenceOperations(db), Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.PaidSettings(), world.Clock);

        var first = await handler.Handle(new GetPublicListingRequest(withAvatar.Id), CancellationToken.None);
        Assert.True(first.Succeeded);
        Assert.Equal("https://cdn.jadded.eg/avatars/m/a.jpg", first.Data!.Seller.AvatarUrl);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(first.Data, WebJson));
        Assert.Equal(
            "https://cdn.jadded.eg/avatars/m/a.jpg",
            doc.RootElement.GetProperty("seller").GetProperty("avatarUrl").GetString());

        var second = await handler.Handle(new GetPublicListingRequest(withoutAvatar.Id), CancellationToken.None);
        Assert.True(second.Succeeded);
        Assert.Null(second.Data!.Seller.AvatarUrl);
    }

    [Fact]
    public void AdminUserSummary_CarriesAvatarUrl()
    {
        var mapper = typeof(AdminUserSummaryDto).Assembly
            .GetType("Jadded.Application.Features.AdminUsers.AdminUserMapper", throwOnError: true)!
            .GetMethod("ToSummary", BindingFlags.Public | BindingFlags.Static)!;
        var user = new User { Id = Guid.NewGuid(), FullName = "A", Email = "a@jadded.eg", AvatarUrl = "/api/auth/avatars/x/y.jpg" };

        var dto = (AdminUserSummaryDto)mapper.Invoke(null, [user])!;

        Assert.Equal("/api/auth/avatars/x/y.jpg", dto.AvatarUrl);
    }

    [Fact]
    public void AvatarEndpoints_HaveTheContractAuthAndRateLimit()
    {
        var controller = typeof(AuthController);

        var upload = controller.GetMethod(nameof(AuthController.UploadAvatar))!;
        Assert.NotNull(upload.GetCustomAttribute<AuthorizeAttribute>());
        Assert.Equal(RateLimitingSetup.AuthPolicy, upload.GetCustomAttribute<EnableRateLimitingAttribute>()?.PolicyName);
        Assert.Equal("file", upload.GetParameters()[0].Name);

        Assert.NotNull(controller.GetMethod(nameof(AuthController.DeleteAvatar))!.GetCustomAttribute<AuthorizeAttribute>());
        Assert.NotNull(controller.GetMethod(nameof(AuthController.GetAvatar))!.GetCustomAttribute<AllowAnonymousAttribute>());
    }

    private static UploadUserAvatarHandler Handler(ApplicationDBContext db, IFileStorage storage, Guid userId) =>
        new(db, new DiscoveryTestUser(userId), storage, new PassThroughImages(), Clock, NullLogger<UploadUserAvatarHandler>.Instance);

    private static Task<Jadded.Application.Common.Bases.Response<AuthUserDto>> UploadAsync(
        ApplicationDBContext db,
        IFileStorage storage,
        Guid userId,
        byte[] bytes) =>
        Handler(db, storage, userId).Handle(new UploadUserAvatarRequest(new MemoryStream(bytes), bytes.Length), CancellationToken.None);

    private static async Task<User> AddUserAsync(ApplicationDBContext db, Action<User>? configure = null)
    {
        var now = Clock.GetUtcNow().UtcDateTime;
        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Avatar User",
            Email = $"avatar-{Guid.NewGuid():N}@jadded.eg",
            Role = UserRoles.User,
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = now,
            UpdatedAt = now,
        };
        configure?.Invoke(user);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"avatar-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class NoOpAccessTokenStateCheck : IAccessTokenStateCheck
    {
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(AccessTokenState.Active);
        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);
        public void InvalidateUser(Guid userId) { }
    }

    private sealed class DeleteFailingFileStorage : IFileStorage
    {
        public List<string> SavedKeys { get; } = [];
        public int DeleteAttempts { get; private set; }

        public Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
        {
            SavedKeys.Add(key);
            return Task.FromResult(key);
        }

        public Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default) => Task.FromResult<Stream?>(null);

        public Task DeleteAsync(string key, CancellationToken cancellationToken = default)
        {
            DeleteAttempts++;
            throw new IOException("Storage is unavailable.");
        }

    public Task<IReadOnlyList<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<string>>([]);

        public UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime) => null;
        public string? CreatePresignedDownload(string key, TimeSpan lifetime) => null;
        public string? GetPublicUrl(string key) => null;
    }
}
