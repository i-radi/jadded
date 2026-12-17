using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Features.AdminUsers;
using Jadded.Application.Features.Auth;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;
using Jadded.Infrastructure.Security;
using Jadded.Persistence.Context;
using Jadded.Persistence.Security;

namespace Jadded.Tests.Unit.Auth;

public sealed class AuthHandlerTests
{
    [Fact]
    public async Task RegisterLoginRefreshLogoutAndMe_FullFlowSucceeds()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var hasher = new PasswordHasherService();
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);

        var register = new RegisterHandler(db, hasher, tokenService, clock);
        var regResult = await register.Handle(new RegisterRequest("Jadded User", "user@jadded.eg", "StrongPass123!", "01012345678"), CancellationToken.None);

        Assert.True(regResult.Succeeded);
        Assert.Equal(HttpStatusCode.Created, regResult.StatusCode);
        Assert.NotEmpty(regResult.Data!.AccessToken);
        Assert.NotEmpty(regResult.Data.RefreshToken);
        Assert.Equal("user@jadded.eg", regResult.Data.User.Email);
        Assert.Equal("+201012345678", regResult.Data.User.PhoneNumber);
        Assert.Equal(UserAccountTypes.Individual, regResult.Data.User.AccountType);

        // Duplicate email returns 409
        var dupResult = await register.Handle(new RegisterRequest("Jadded User 2", "USER@jadded.eg", "StrongPass123!", "01012345678"), CancellationToken.None);
        Assert.False(dupResult.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, dupResult.StatusCode);
        Assert.Equal(ApiErrorCodes.EmailAlreadyExists, dupResult.ErrorCode);

        // Invalid login returns 401
        var login = new LoginHandler(db, hasher, tokenService, clock);
        var badLogin = await login.Handle(new LoginRequest("user@jadded.eg", "WrongPass"), CancellationToken.None);
        Assert.False(badLogin.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, badLogin.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidCredentials, badLogin.ErrorCode);

        // Valid login returns 200
        var okLogin = await login.Handle(new LoginRequest("user@jadded.eg", "StrongPass123!"), CancellationToken.None);
        Assert.True(okLogin.Succeeded);
        Assert.Equal(HttpStatusCode.OK, okLogin.StatusCode);

        // Refresh rotates token
        var refresh = new RefreshTokenHandler(db, tokenService, clock);
        var firstRefresh = await refresh.Handle(new RefreshTokenRequest(okLogin.Data!.RefreshToken), CancellationToken.None);
        Assert.True(firstRefresh.Succeeded);
        Assert.NotEqual(okLogin.Data.RefreshToken, firstRefresh.Data!.RefreshToken);

        // Reusing old refresh token fails with 401
        var replay = await refresh.Handle(new RefreshTokenRequest(okLogin.Data.RefreshToken), CancellationToken.None);
        Assert.False(replay.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidRefreshToken, replay.ErrorCode);

        // Current user
        var currentUser = new TestCurrentUser(regResult.Data.User.Id, regResult.Data.User.Email);
        var me = new GetCurrentUserHandler(db, currentUser);
        var meResult = await me.Handle(new GetCurrentUserRequest(), CancellationToken.None);
        Assert.True(meResult.Succeeded);
        Assert.Equal("Jadded User", meResult.Data!.FullName);

        // Logout revokes token
        var logout = new LogoutHandler(db, currentUser, tokenService, clock);
        var logoutResult = await logout.Handle(new LogoutRequest(firstRefresh.Data.RefreshToken), CancellationToken.None);
        Assert.True(logoutResult.Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, logoutResult.StatusCode);

        var afterLogout = await refresh.Handle(new RefreshTokenRequest(firstRefresh.Data.RefreshToken), CancellationToken.None);
        Assert.False(afterLogout.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, afterLogout.StatusCode);
    }

    [Fact]
    public async Task BootstrapAdminSeeder_CreatesAdminIdempotently_AndAdminCanLogin()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var hasher = new PasswordHasherService();
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);
        var adminOptions = Options.Create(new BootstrapAdminOptions
        {
            Email = "admin@jadded.eg",
            Password = "Admin@123456",
            FullName = "Jadded Admin",
        });

        var seeder = new BootstrapAdminSeeder(db, hasher, clock, adminOptions, NullLogger<BootstrapAdminSeeder>.Instance);
        await seeder.EnsureAdminAsync(CancellationToken.None);
        await seeder.EnsureAdminAsync(CancellationToken.None);

        var admins = await db.Users.Where(x => x.Email == "admin@jadded.eg").ToListAsync();
        Assert.Single(admins);
        Assert.Equal(UserRoles.Admin, admins[0].Role);
        Assert.True(admins[0].IsActive);

        var login = new LoginHandler(db, hasher, tokenService, clock);
        var loginResult = await login.Handle(new LoginRequest("admin@jadded.eg", "Admin@123456"), CancellationToken.None);

        Assert.True(loginResult.Succeeded);
        Assert.Equal(HttpStatusCode.OK, loginResult.StatusCode);
        Assert.Equal(UserRoles.Admin, loginResult.Data!.User.Role);
        Assert.Equal([UserRoles.Admin], loginResult.Data.User.Roles);
    }

    [Fact]
    public async Task RegisterValidator_AndMerchantGovernance_AndDeleteAccount_Succeed()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var hasher = new PasswordHasherService();
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);

        // Validator rejects invalid Egyptian phone and Merchant without ShowroomName
        var validator = new RegisterRequestValidator();
        var badPhone = await validator.ValidateAsync(new RegisterRequest("Ali", "ali@jadded.eg", "StrongPass123!", "12345"));
        Assert.False(badPhone.IsValid);
        var missingShowroom = await validator.ValidateAsync(new RegisterRequest("Ali", "ali@jadded.eg", "StrongPass123!", "01012345678", UserAccountTypes.Merchant, null));
        Assert.False(missingShowroom.IsValid);

        // Register Individual user
        var register = new RegisterHandler(db, hasher, tokenService, clock);
        var regResult = await register.Handle(new RegisterRequest("Ali Seller", "ali@jadded.eg", "StrongPass123!", "01012345678"), CancellationToken.None);
        Assert.True(regResult.Succeeded);
        var userId = regResult.Data!.User.Id;

        // Admin reclassifies Individual -> Merchant and verifies badge
        var adminCtx = new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg");
        var reclassify = new ReclassifyMerchantHandler(db, adminCtx, clock);
        var reclassResult = await reclassify.Handle(new ReclassifyMerchantRequest(userId, "Maadi Appliances", "Frequent commercial postings"), CancellationToken.None);
        Assert.True(reclassResult.Succeeded);
        Assert.Equal(UserAccountTypes.Merchant, reclassResult.Data!.AccountType);
        Assert.Equal("Maadi Appliances", reclassResult.Data.ShowroomName);
        Assert.False(reclassResult.Data.IsVerifiedMerchant);

        var verify = new VerifyMerchantHandler(db, adminCtx, clock);
        var verifyResult = await verify.Handle(new VerifyMerchantRequest(userId, true, "Verified showroom"), CancellationToken.None);
        Assert.True(verifyResult.Succeeded);
        Assert.True(verifyResult.Data!.IsVerifiedMerchant);

        // Self-service account deletion anonymizes PII, revokes tokens, and logs audit
        var userCtx = new TestCurrentUser(userId, "ali@jadded.eg");
        var deleteHandler = new DeleteMyAccountHandler(db, userCtx, clock);
        var deleteResult = await deleteHandler.Handle(new DeleteMyAccountRequest(), CancellationToken.None);
        Assert.True(deleteResult.Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, deleteResult.StatusCode);

        var deletedUser = await db.Users.IgnoreQueryFilters().FirstAsync(x => x.Id == userId);
        Assert.True(deletedUser.IsDeleted);
        Assert.Null(deletedUser.PhoneNumber);
        Assert.Equal("Deleted User", deletedUser.FullName);

        var auditActions = await db.AuditLogs.Select(x => x.Action).ToListAsync();
        Assert.Contains("USER_RECLASSIFIED_TO_MERCHANT", auditActions);
        Assert.Contains("MERCHANT_VERIFIED", auditActions);
        Assert.Contains("USER_SELF_DELETED", auditActions);
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"auth-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class TestCurrentUser(Guid id, string email) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public Guid? SessionId => null;
    }
}
