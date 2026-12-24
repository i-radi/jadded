using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Auth;
using Jadded.Application.Notifications;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;
using Jadded.Infrastructure.Security;
using Jadded.Persistence.Context;
using Jadded.Persistence.Security;
using Jadded.Tests.Unit.Security;

namespace Jadded.Tests.Unit.AdminUsers;

public sealed class AdminGovernanceTests
{
    [Fact]
    public async Task BanUserHandler_BansUser_RevokesTokens_LogsAudit_SendsEmail_AndRejectsAdminOrSelf()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var adminId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var otherAdminId = Guid.NewGuid();

        db.Users.AddRange(
            CreateUser(adminId, "admin@jadded.eg", UserRoles.Admin),
            CreateUser(otherAdminId, "otheradmin@jadded.eg", UserRoles.Admin),
            CreateUser(userId, "target@jadded.eg", UserRoles.User));
        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            TokenHash = "active-hash",
            ExpiresAt = clock.GetUtcNow().UtcDateTime.AddDays(7),
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync();

        var tokenState = new SpyAccessTokenStateCheck();
        var emailSender = new CapturingEmailSender();
        var handler = new BanUserHandler(
            db,
            new TestCurrentUser(adminId, "admin@jadded.eg"),
            tokenState,
            emailSender,
            Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db),
            clock,
            NullLogger<BanUserHandler>.Instance);

        var res = await handler.Handle(new BanUserRequest(userId, "Repeated policy violations"), CancellationToken.None);
        Assert.True(res.Succeeded);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.True(res.Data!.IsBanned);
        Assert.Equal("Repeated policy violations", res.Data.BanReason);

        var token = await db.RefreshTokens.SingleAsync(x => x.UserId == userId);
        Assert.NotNull(token.RevokedAt);
        Assert.Contains(userId, tokenState.InvalidatedUsers);
        Assert.Single(emailSender.SentMessages);
        Assert.Equal("target@jadded.eg", emailSender.SentMessages[0].To);
        Assert.Contains("USER_BANNED", await db.AuditLogs.Select(x => x.Action).ToListAsync());

        // Rejects banning self or another Admin -> 400 CANNOT_BAN_ADMIN
        var selfBan = await handler.Handle(new BanUserRequest(adminId, "Self ban attempt"), CancellationToken.None);
        Assert.False(selfBan.Succeeded);
        Assert.Equal(HttpStatusCode.BadRequest, selfBan.StatusCode);
        Assert.Equal(ApiErrorCodes.CannotBanAdmin, selfBan.ErrorCode);

        var adminBan = await handler.Handle(new BanUserRequest(otherAdminId, "Admin ban attempt"), CancellationToken.None);
        Assert.False(adminBan.Succeeded);
        Assert.Equal(HttpStatusCode.BadRequest, adminBan.StatusCode);
        Assert.Equal(ApiErrorCodes.CannotBanAdmin, adminBan.ErrorCode);
    }

    [Fact]
    public async Task UnbanUserHandler_ClearsBanFields_LogsAudit_AndInvalidatesCache()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var adminId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var user = CreateUser(userId, "banned@jadded.eg", UserRoles.User);
        user.IsBanned = true;
        user.BanReason = "Spam";
        user.BannedAt = clock.GetUtcNow().UtcDateTime.AddHours(-1);
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var tokenState = new SpyAccessTokenStateCheck();
        var handler = new UnbanUserHandler(db, new TestCurrentUser(adminId, "admin@jadded.eg"), tokenState,
            Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.QuotaProvider(db, clock: clock), new Jadded.Tests.Unit.AdminUsers.NoOpUnbanNotifier(), Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db), clock);

        var res = await handler.Handle(new UnbanUserRequest(userId, "Appeal accepted"), CancellationToken.None);
        Assert.True(res.Succeeded);
        Assert.False(res.Data!.IsBanned);
        Assert.Null(res.Data.BanReason);

        var updated = await db.Users.SingleAsync(x => x.Id == userId);
        Assert.False(updated.IsBanned);
        Assert.Null(updated.BanReason);
        Assert.Null(updated.BannedAt);
        Assert.Contains(userId, tokenState.InvalidatedUsers);
        Assert.Contains("USER_UNBANNED", await db.AuditLogs.Select(x => x.Action).ToListAsync());
    }

    [Fact]
    public async Task UpdateUserRoleHandler_PromotesDemotes_ProtectsSelfAndLastAdmin_AndRejectsBannedPromotion()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var adminId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var bannedId = Guid.NewGuid();

        var bannedUser = CreateUser(bannedId, "banned@jadded.eg", UserRoles.User);
        bannedUser.IsBanned = true;
        bannedUser.BanReason = "Fraud";

        db.Users.AddRange(
            CreateUser(adminId, "admin@jadded.eg", UserRoles.Admin),
            CreateUser(userId, "user@jadded.eg", UserRoles.User),
            bannedUser);
        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            TokenHash = "user-refresh-hash",
            ExpiresAt = clock.GetUtcNow().UtcDateTime.AddDays(7),
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync();

        var tokenState = new SpyAccessTokenStateCheck();
        var handler = new UpdateUserRoleHandler(db, new TestCurrentUser(adminId, "admin@jadded.eg"), tokenState, Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db), clock);

        // Self role change -> 400 SELF_ROLE_CHANGE_NOT_ALLOWED
        var selfChange = await handler.Handle(new UpdateUserRoleRequest(adminId, UserRoles.User, "Self"), CancellationToken.None);
        Assert.False(selfChange.Succeeded);
        Assert.Equal(HttpStatusCode.BadRequest, selfChange.StatusCode);
        Assert.Equal(ApiErrorCodes.SelfRoleChangeNotAllowed, selfChange.ErrorCode);

        // Promote banned user -> 400
        var promoteBanned = await handler.Handle(new UpdateUserRoleRequest(bannedId, UserRoles.Admin, "Promote"), CancellationToken.None);
        Assert.False(promoteBanned.Succeeded);
        Assert.Equal(HttpStatusCode.BadRequest, promoteBanned.StatusCode);

        // Promote User -> Admin
        var promote = await handler.Handle(new UpdateUserRoleRequest(userId, UserRoles.Admin, "Ops team"), CancellationToken.None);
        Assert.True(promote.Succeeded);
        Assert.Equal(UserRoles.Admin, promote.Data!.Role);
        Assert.Contains(userId, tokenState.InvalidatedUsers);

        // Demote Admin -> User (revokes active RefreshTokens + invalidates cache + writes audit log)
        var demote = await handler.Handle(new UpdateUserRoleRequest(userId, UserRoles.User, "Step down"), CancellationToken.None);
        Assert.True(demote.Succeeded);
        Assert.Equal(UserRoles.User, demote.Data!.Role);
        Assert.NotNull((await db.RefreshTokens.SingleAsync(x => x.UserId == userId)).RevokedAt);
        var auditActions = await db.AuditLogs.Select(x => x.Action).ToListAsync();
        Assert.Contains("USER_PROMOTED_TO_ADMIN", auditActions);
        Assert.Contains("USER_DEMOTED_TO_USER", auditActions);

        // Last active Admin protection (another actor tries to demote the only remaining Admin)
        var otherActorHandler = new UpdateUserRoleHandler(db, new TestCurrentUser(userId, "user@jadded.eg"), tokenState, Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db), clock);
        var lastAdmin = await otherActorHandler.Handle(new UpdateUserRoleRequest(adminId, UserRoles.User, "Demote last"), CancellationToken.None);
        Assert.False(lastAdmin.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, lastAdmin.StatusCode);
        Assert.Equal(ApiErrorCodes.LastAdminProtected, lastAdmin.ErrorCode);
    }

    [Fact]
    public async Task RefreshTokenHandler_BannedUserWithRevokedToken_Returns403UserBanned()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);
        var user = CreateUser(Guid.NewGuid(), "banned@jadded.eg", UserRoles.User);
        user.IsBanned = true;
        user.BanReason = "Abuse";
        db.Users.Add(user);

        var pair = tokenService.GenerateTokenPair(user, Guid.NewGuid());
        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TokenHash = pair.RefreshTokenHash,
            ExpiresAt = pair.RefreshExpiresAt,
            RevokedAt = clock.GetUtcNow().UtcDateTime,
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync();

        var refreshHandler = SecurityHandlers.Refresh(db, tokenService, clock);
        var res = await refreshHandler.Handle(new RefreshTokenRequest(pair.RefreshToken), CancellationToken.None);

        Assert.False(res.Succeeded);
        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.Equal(ApiErrorCodes.UserBanned, res.ErrorCode);
    }

    private static User CreateUser(Guid id, string email, string role) => new()
    {
        Id = id,
        FullName = "Test User",
        Email = email,
        PasswordHash = "hash",
        Role = role,
        IsActive = true,
        IsEmailVerified = true,
        AccountType = UserAccountTypes.Individual,
    };

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"admin-gov-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestCurrentUser(Guid id, string email) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public Guid? SessionId => null;
    }

    private sealed class EmptyHeaderAccessor : IRequestHeaderAccessor
    {
        public string? GetHeader(string name) => null;
        public void SetResponseHeader(string name, string value) { }
    }

    private sealed class SpyAccessTokenStateCheck : IAccessTokenStateCheck
    {
        public List<Guid> InvalidatedUsers { get; } = [];
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(AccessTokenState.Active);
        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);
        public void InvalidateUser(Guid userId) => InvalidatedUsers.Add(userId);
    }

    private sealed class CapturingEmailSender : IEmailSender
    {
        public List<EmailMessage> SentMessages { get; } = [];
        public Task SendAsync(EmailMessage message, CancellationToken ct = default)
        {
            SentMessages.Add(message);
            return Task.CompletedTask;
        }
        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) => Task.CompletedTask;
    }
}
