using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Features.Auth;
using RadiBoilerplate.Domain.Commons;
using RadiBoilerplate.Infrastructure.Security;
using RadiBoilerplate.Persistence.Context;

namespace RadiBoilerplate.Tests.Unit.Auth;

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
        var regResult = await register.Handle(new RegisterRequest("Radi User", "radi@example.com", "StrongPass123!"), CancellationToken.None);

        Assert.True(regResult.Succeeded);
        Assert.Equal(HttpStatusCode.Created, regResult.StatusCode);
        Assert.NotEmpty(regResult.Data!.AccessToken);
        Assert.NotEmpty(regResult.Data.RefreshToken);
        Assert.Equal("radi@example.com", regResult.Data.User.Email);

        // Duplicate email returns 409
        var dupResult = await register.Handle(new RegisterRequest("Radi User 2", "RADI@example.com", "StrongPass123!"), CancellationToken.None);
        Assert.False(dupResult.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, dupResult.StatusCode);
        Assert.Equal(ApiErrorCodes.EmailAlreadyExists, dupResult.ErrorCode);

        // Invalid login returns 401
        var login = new LoginHandler(db, hasher, tokenService, clock);
        var badLogin = await login.Handle(new LoginRequest("radi@example.com", "WrongPass"), CancellationToken.None);
        Assert.False(badLogin.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, badLogin.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidCredentials, badLogin.ErrorCode);

        // Valid login returns 200
        var okLogin = await login.Handle(new LoginRequest("radi@example.com", "StrongPass123!"), CancellationToken.None);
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
        Assert.Equal("Radi User", meResult.Data!.FullName);

        // Logout revokes token
        var logout = new LogoutHandler(db, currentUser, tokenService, clock);
        var logoutResult = await logout.Handle(new LogoutRequest(firstRefresh.Data.RefreshToken), CancellationToken.None);
        Assert.True(logoutResult.Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, logoutResult.StatusCode);

        var afterLogout = await refresh.Handle(new RefreshTokenRequest(firstRefresh.Data.RefreshToken), CancellationToken.None);
        Assert.False(afterLogout.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, afterLogout.StatusCode);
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
