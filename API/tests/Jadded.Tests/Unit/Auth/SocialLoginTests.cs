using Jadded.Application.Features.Config;
using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Integrations;
using Jadded.Application.Notifications;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;
using Jadded.Infrastructure.Security;
using Jadded.Persistence.Context;
using Jadded.Persistence.Security;
using Jadded.Tests.Unit.Security;

namespace Jadded.Tests.Unit.Auth;

public sealed class SocialLoginTests
{
    [Fact]
    public async Task GoogleLogin_NewUser_CreatesUserAndExternalLogin_ReturnsRequiresProfileCompletion()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var verifier = new FakeExternalIdentityVerifier
        {
            GoogleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Google, "google-sub-1", "NewUser@Jadded.eg", true, "Google Buyer"),
        };
        var handler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock));

        var result = await handler.Handle(new GoogleOAuthLoginRequest("valid-google-token"), CancellationToken.None);

        Assert.True(result.Succeeded);
        Assert.Equal(HttpStatusCode.OK, result.StatusCode);
        Assert.True(result.Data!.IsNewUser);
        Assert.True(result.Data.RequiresProfileCompletion);
        Assert.True(result.Data.User.IsEmailVerified);
        Assert.Equal("newuser@jadded.eg", result.Data.User.Email);

        var user = await db.Users.SingleAsync();
        Assert.Equal(UserRoles.User, user.Role);
        Assert.True(user.IsEmailVerified);
        Assert.Equal(string.Empty, user.PasswordHash);
        Assert.Null(user.PhoneNumber);

        var login = await db.UserExternalLogins.SingleAsync();
        Assert.Equal(ExternalAuthProviders.Google, login.Provider);
        Assert.Equal("google-sub-1", login.ProviderSubject);
        Assert.Equal(user.Id, login.UserId);
    }

    [Fact]
    public async Task AppleLogin_FirstSignInWithPrivateRelayAndFullName_SubsequentSignInWithoutEmailSucceeds()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var verifier = new FakeExternalIdentityVerifier
        {
            AppleClaims = new ExternalIdentityClaims(
                ExternalAuthProviders.Apple,
                "apple-sub-1",
                "xyz123@privaterelay.appleid.com",
                true,
                null),
        };
        var handler = new AppleOAuthLoginHandler(CreateService(db, verifier, clock));

        var first = await handler.Handle(new AppleOAuthLoginRequest("apple-token-1", "Sara Apple", new SignupAttribution("tiktok")), CancellationToken.None);
        Assert.True(first.Succeeded);
        Assert.True(first.Data!.IsNewUser);
        Assert.Equal("Sara Apple", first.Data.User.FullName);
        Assert.Equal("xyz123@privaterelay.appleid.com", first.Data.User.Email);

        // Subsequent Apple sign-in omits email and fullName
        verifier.AppleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Apple, "apple-sub-1", null, false, null);
        var second = await handler.Handle(new AppleOAuthLoginRequest("apple-token-2", null, new SignupAttribution("facebook")), CancellationToken.None);
        Assert.True(second.Succeeded);
        Assert.False(second.Data!.IsNewUser);
        Assert.Equal(first.Data.User.Id, second.Data.User.Id);
        Assert.Equal("Sara Apple", second.Data.User.FullName);

        // First touch: the later sign-in does not overwrite what was stored at creation.
        Assert.Equal("tiktok", (await db.Users.SingleAsync()).SignupUtmSource);
    }

    [Fact]
    public async Task GoogleLogin_LinksExistingUnverifiedEmailUser_ClearsPasswordAndConsumesPendingOtps()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var hasher = new PasswordHasherService();
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);
        var emailSender = new NoOpEmailSender();
        var otpService = new EmailOtpService(db, emailSender, new EmptyHeaderAccessor(), clock);

        var register = new RegisterHandler(db, hasher, otpService, new EmptyHeaderAccessor(), clock);
        await register.Handle(new RegisterRequest("Pending User", "linkme@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);

        var verifier = new FakeExternalIdentityVerifier
        {
            GoogleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Google, "google-sub-link", "linkme@jadded.eg", true, "Pending User"),
        };
        var googleHandler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock, tokenService));
        var linkRes = await googleHandler.Handle(new GoogleOAuthLoginRequest("google-token"), CancellationToken.None);

        Assert.True(linkRes.Succeeded);
        Assert.False(linkRes.Data!.IsNewUser);
        Assert.True(linkRes.Data.User.IsEmailVerified);

        var user = await db.Users.SingleAsync(x => x.Email == "linkme@jadded.eg");
        Assert.True(user.IsEmailVerified);
        Assert.Equal(string.Empty, user.PasswordHash);

        var otp = await db.OtpCodes.SingleAsync();
        Assert.NotNull(otp.ConsumedAt);

        // Old password login now fails with 401 INVALID_CREDENTIALS
        var loginHandler = SecurityHandlers.Login(db, hasher, tokenService, clock);
        var pwLogin = await loginHandler.Handle(new LoginRequest("linkme@jadded.eg", "StrongPass123!"), CancellationToken.None);
        Assert.False(pwLogin.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, pwLogin.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidCredentials, pwLogin.ErrorCode);
    }

    [Theory]
    [InlineData("en-GB", "en")]
    [InlineData(null, "ar")]
    public async Task SocialLogin_FirstSignIn_StoresTheRequestLanguage(string? acceptLanguage, string expected)
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var verifier = new FakeExternalIdentityVerifier
        {
            GoogleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Google, "google-lang", "lang@jadded.eg", true, "Lang"),
        };
        var handler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock, acceptLanguage: acceptLanguage));

        var result = await handler.Handle(new GoogleOAuthLoginRequest("token"), CancellationToken.None);

        Assert.Equal(expected, result.Data!.User.PreferredLanguage);
        Assert.Equal(expected, (await db.Users.SingleAsync()).PreferredLanguage);
    }

    [Fact]
    public async Task SocialLogin_UnverifiedProviderEmail_Returns403OauthEmailUnverified()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var verifier = new FakeExternalIdentityVerifier
        {
            GoogleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Google, "google-unverified", "unverified@jadded.eg", false, "Unverified"),
        };
        var handler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock));

        var result = await handler.Handle(new GoogleOAuthLoginRequest("token"), CancellationToken.None);

        Assert.False(result.Succeeded);
        Assert.Equal(HttpStatusCode.Forbidden, result.StatusCode);
        Assert.Equal(ApiErrorCodes.OauthEmailUnverified, result.ErrorCode);
    }

    [Fact]
    public async Task SocialLogin_AdminAccount_Returns403SocialLoginNotAllowedForAdmin()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        db.Users.Add(new User
        {
            Id = Guid.NewGuid(),
            FullName = "Admin",
            Email = "admin@jadded.eg",
            PasswordHash = "hash",
            Role = UserRoles.Admin,
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync();

        var verifier = new FakeExternalIdentityVerifier
        {
            GoogleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Google, "google-admin", "admin@jadded.eg", true, "Admin"),
        };
        var handler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock));

        var result = await handler.Handle(new GoogleOAuthLoginRequest("token"), CancellationToken.None);

        Assert.False(result.Succeeded);
        Assert.Equal(HttpStatusCode.Forbidden, result.StatusCode);
        Assert.Equal(ApiErrorCodes.SocialLoginNotAllowedForAdmin, result.ErrorCode);
    }

    [Fact]
    public async Task SocialLogin_InvalidToken_Returns401OauthTokenInvalid()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var verifier = new FakeExternalIdentityVerifier { GoogleClaims = null };
        var handler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock));

        var result = await handler.Handle(new GoogleOAuthLoginRequest("bad-token"), CancellationToken.None);

        Assert.False(result.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, result.StatusCode);
        Assert.Equal(ApiErrorCodes.OauthTokenInvalid, result.ErrorCode);
    }

    [Fact]
    public async Task SocialLogin_UnconfiguredProvider_Returns503OauthProviderUnconfigured()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var verifier = new FakeExternalIdentityVerifier();
        var emptyOAuth = Options.Create(new OAuthOptions());
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);
        var service = new SocialLoginService(db, verifier, tokenService, emptyOAuth, new EmptyHeaderAccessor(), clock);
        var handler = new GoogleOAuthLoginHandler(service);

        var result = await handler.Handle(new GoogleOAuthLoginRequest("token"), CancellationToken.None);

        Assert.False(result.Succeeded);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, result.StatusCode);
        Assert.Equal(ApiErrorCodes.OauthProviderUnconfigured, result.ErrorCode);
    }

    [Fact]
    public async Task SocialLogin_BannedUser_Returns403UserBanned()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        db.Users.Add(new User
        {
            Id = Guid.NewGuid(),
            FullName = "Banned User",
            Email = "banned@jadded.eg",
            PasswordHash = string.Empty,
            Role = UserRoles.User,
            IsActive = true,
            IsBanned = true,
            IsEmailVerified = true,
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync();

        var verifier = new FakeExternalIdentityVerifier
        {
            GoogleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Google, "google-banned", "banned@jadded.eg", true, "Banned"),
        };
        var handler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock));

        var result = await handler.Handle(new GoogleOAuthLoginRequest("token"), CancellationToken.None);

        Assert.False(result.Succeeded);
        Assert.Equal(HttpStatusCode.Forbidden, result.StatusCode);
        Assert.Equal(ApiErrorCodes.UserBanned, result.ErrorCode);
    }

    [Fact]
    public async Task DeleteMyAccount_SoftDeletesExternalLoginsAndOtpCodes_AllowsCleanReSignup()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var verifier = new FakeExternalIdentityVerifier
        {
            GoogleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Google, "google-resignup", "resignup@jadded.eg", true, "Re Signup", clock.GetUtcNow()),
        };
        var googleHandler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock));

        var firstLogin = await googleHandler.Handle(new GoogleOAuthLoginRequest("token-1"), CancellationToken.None);
        Assert.True(firstLogin.Succeeded);
        var firstUserId = firstLogin.Data!.User.Id;
        Assert.Equal(["google"], firstLogin.Data.User.LinkedProviders);
        Assert.False(firstLogin.Data.User.HasPassword);
        var me = await new GetCurrentUserHandler(db, new TestUser(firstUserId)).Handle(new GetCurrentUserRequest(), CancellationToken.None);
        Assert.Equal(["google"], me.Data!.LinkedProviders);

        db.OtpCodes.Add(new OtpCode
        {
            Id = Guid.NewGuid(),
            UserId = firstUserId,
            Channel = OtpChannels.Email,
            Purpose = OtpPurposes.RegisterEmail,
            Destination = "resignup@jadded.eg",
            CodeHash = "hash",
            ExpiresAt = clock.GetUtcNow().UtcDateTime.AddMinutes(10),
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync();

        var deleteHandler = SecurityHandlers.DeleteAccount(db, firstUserId, clock, verifier: verifier);
        var deleteRes = await deleteHandler.Handle(new DeleteMyAccountRequest(Provider: "google", IdToken: "fresh"), CancellationToken.None);
        Assert.True(deleteRes.Succeeded);

        var deletedExternalLogin = await db.UserExternalLogins.IgnoreQueryFilters().SingleAsync();
        Assert.True(deletedExternalLogin.IsDeleted);
        var deletedOtp = await db.OtpCodes.IgnoreQueryFilters().SingleAsync();
        Assert.True(deletedOtp.IsDeleted);

        // Re-signup with the exact same Google (provider, subject) succeeds cleanly as a new user
        var secondLogin = await googleHandler.Handle(new GoogleOAuthLoginRequest("token-2"), CancellationToken.None);
        Assert.True(secondLogin.Succeeded);
        Assert.True(secondLogin.Data!.IsNewUser);
        Assert.NotEqual(firstUserId, secondLogin.Data.User.Id);
    }

    [Theory]
    [InlineData(null, false)]
    [InlineData("2020-01-01", false)]
    [InlineData(LegalDocuments.CurrentVersion, true)]
    public async Task SocialLogin_RecordsTheTerms_OnlyWithTheCurrentVersion_ForNewAndExistingUsers(string? version, bool recorded)
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var verifier = new FakeExternalIdentityVerifier
        {
            GoogleClaims = new ExternalIdentityClaims(ExternalAuthProviders.Google, "google-terms", "terms@jadded.eg", true, "Terms"),
        };
        var handler = new GoogleOAuthLoginHandler(CreateService(db, verifier, clock));

        var first = await handler.Handle(new GoogleOAuthLoginRequest("token", AcceptedTermsVersion: version), CancellationToken.None);
        var returning = await handler.Handle(new GoogleOAuthLoginRequest("token", AcceptedTermsVersion: version), CancellationToken.None);

        Assert.True(first.Succeeded);
        Assert.True(returning.Succeeded);
        Assert.Equal(!recorded, first.Data!.User.RequiresTermsAcceptance);
        Assert.Equal(!recorded, returning.Data!.User.RequiresTermsAcceptance);
        Assert.Equal(recorded ? 1 : 0, await db.AuditLogs.CountAsync(a => a.Action == "TERMS_ACCEPTED"));

        // An account that signed in without it is recorded the next time the current version arrives.
        var later = await handler.Handle(
            new GoogleOAuthLoginRequest("token", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        Assert.False(later.Data!.User.RequiresTermsAcceptance);
        Assert.Equal(1, await db.AuditLogs.CountAsync(a => a.Action == "TERMS_ACCEPTED"));
    }

    private static SocialLoginService CreateService(
        ApplicationDBContext db,
        IExternalIdentityVerifier verifier,
        TimeProvider clock,
        ITokenService? tokenService = null,
        string? acceptLanguage = null)
    {
        var oauth = Options.Create(new OAuthOptions
        {
            Google = new OAuthProviderOptions { ClientIds = ["google-client-id"] },
            Apple = new AppleOAuthOptions { ClientIds = ["com.jadded.app"] },
        });
        return new SocialLoginService(
            db,
            verifier,
            tokenService ?? new JwtTokenService(Options.Create(new AuthOptions()), clock),
            oauth,
            new EmptyHeaderAccessor(acceptLanguage),
            clock);
    }

    private static ApplicationDBContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase($"social-auth-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDBContext(options);
    }

    private sealed class FakeExternalIdentityVerifier : IExternalIdentityVerifier
    {
        public ExternalIdentityClaims? GoogleClaims { get; set; }
        public ExternalIdentityClaims? AppleClaims { get; set; }

        public Task<ExternalIdentityClaims?> VerifyGoogleIdTokenAsync(string idToken, CancellationToken ct = default) =>
            Task.FromResult(GoogleClaims);

        public Task<ExternalIdentityClaims?> VerifyAppleIdTokenAsync(string idToken, CancellationToken ct = default) =>
            Task.FromResult(AppleClaims);
    }

    private sealed class TestCurrentUser(Guid id, string email) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => email;
        public Guid? SessionId => null;
    }

    private sealed class EmptyHeaderAccessor(string? acceptLanguage = null) : IRequestHeaderAccessor
    {
        public string? GetHeader(string name) => name == "Accept-Language" ? acceptLanguage : null;
        public void SetResponseHeader(string name, string value) { }
    }

    private sealed class NoOpEmailSender : IEmailSender
    {
        public Task SendAsync(EmailMessage message, CancellationToken ct = default) => Task.CompletedTask;
        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) => Task.CompletedTask;
    }

    private sealed class NoOpAccessTokenStateCheck : IAccessTokenStateCheck
    {
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(AccessTokenState.Active);
        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);
        public void InvalidateUser(Guid userId) { }
    }
}
