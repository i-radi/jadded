using Jadded.Application.Features.Config;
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
        var emailSender = new CapturingEmailSender();
        var otpService = new EmailOtpService(db, emailSender, new EmptyHeaderAccessor(), clock);

        var register = new RegisterHandler(db, hasher, otpService, new EmptyHeaderAccessor(), clock);
        var regResult = await register.Handle(new RegisterRequest("Jadded User", "user@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);

        Assert.True(regResult.Succeeded);
        Assert.Equal(HttpStatusCode.Created, regResult.StatusCode);
        Assert.True(regResult.Data!.RequiresEmailVerification);
        Assert.Equal("user@jadded.eg", regResult.Data.Email);
        var otpCode = emailSender.CodesByEmail["user@jadded.eg"];

        var verifyOtp = new VerifyEmailOtpHandler(db, tokenService, clock);
        var verifyResult = await verifyOtp.Handle(new VerifyEmailOtpRequest("user@jadded.eg", otpCode), CancellationToken.None);
        Assert.True(verifyResult.Succeeded);
        Assert.NotEmpty(verifyResult.Data!.AccessToken);
        Assert.NotEmpty(verifyResult.Data.RefreshToken);
        Assert.Equal("user@jadded.eg", verifyResult.Data.User.Email);
        Assert.Equal("+201012345678", verifyResult.Data.User.PhoneNumber);
        Assert.Equal(UserAccountTypes.Individual, verifyResult.Data.User.AccountType);
        Assert.True(verifyResult.Data.User.IsEmailVerified);

        // Duplicate email returns 409
        var dupResult = await register.Handle(new RegisterRequest("Jadded User 2", "USER@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        Assert.False(dupResult.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, dupResult.StatusCode);
        Assert.Equal(ApiErrorCodes.EmailAlreadyExists, dupResult.ErrorCode);

        // Invalid login returns 401
        var login = SecurityHandlers.Login(db, hasher, tokenService, clock);
        var badLogin = await login.Handle(new LoginRequest("user@jadded.eg", "WrongPass"), CancellationToken.None);
        Assert.False(badLogin.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, badLogin.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidCredentials, badLogin.ErrorCode);

        // Valid login returns 200
        var okLogin = await login.Handle(new LoginRequest("user@jadded.eg", "StrongPass123!"), CancellationToken.None);
        Assert.True(okLogin.Succeeded);
        Assert.Equal(HttpStatusCode.OK, okLogin.StatusCode);

        // Refresh rotates token
        var refresh = SecurityHandlers.Refresh(db, tokenService, clock);
        var firstRefresh = await refresh.Handle(new RefreshTokenRequest(okLogin.Data!.RefreshToken), CancellationToken.None);
        Assert.True(firstRefresh.Succeeded);
        Assert.NotEqual(okLogin.Data.RefreshToken, firstRefresh.Data!.RefreshToken);

        // Reusing the old refresh token right away is treated as a race between two honest requests
        var replay = await refresh.Handle(new RefreshTokenRequest(okLogin.Data.RefreshToken), CancellationToken.None);
        Assert.False(replay.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, replay.StatusCode);
        Assert.Equal(ApiErrorCodes.RefreshAlreadyRotated, replay.ErrorCode);

        // Current user
        var currentUser = new TestCurrentUser(verifyResult.Data.User.Id, verifyResult.Data.User.Email);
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

        var login = SecurityHandlers.Login(db, hasher, tokenService, clock);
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
        var badPhone = await validator.ValidateAsync(new RegisterRequest("Ali", "ali@jadded.eg", "StrongPass123!", "12345", AcceptedTermsVersion: LegalDocuments.CurrentVersion));
        Assert.False(badPhone.IsValid);
        var missingShowroom = await validator.ValidateAsync(new RegisterRequest("Ali", "ali@jadded.eg", "StrongPass123!", "01012345678", UserAccountTypes.Merchant, null, AcceptedTermsVersion: LegalDocuments.CurrentVersion));
        Assert.False(missingShowroom.IsValid);

        // Register Individual user
        var emailSender = new CapturingEmailSender();
        var otpService = new EmailOtpService(db, emailSender, new EmptyHeaderAccessor(), clock);
        var register = new RegisterHandler(db, hasher, otpService, new EmptyHeaderAccessor(), clock);
        var regResult = await register.Handle(new RegisterRequest("Ali Seller", "ali@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        Assert.True(regResult.Succeeded);
        var verifyOtp = new VerifyEmailOtpHandler(db, tokenService, clock);
        var verifyOtpResult = await verifyOtp.Handle(new VerifyEmailOtpRequest("ali@jadded.eg", emailSender.CodesByEmail["ali@jadded.eg"]), CancellationToken.None);
        Assert.True(verifyOtpResult.Succeeded);
        var userId = verifyOtpResult.Data!.User.Id;

        // Admin reclassifies Individual -> Merchant and verifies badge
        var adminCtx = new TestCurrentUser(Guid.NewGuid(), "admin@jadded.eg");
        var reclassify = new ReclassifyMerchantHandler(db, adminCtx, Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db), clock);
        var reclassResult = await reclassify.Handle(new ReclassifyMerchantRequest(userId, "Maadi Appliances", "Frequent commercial postings"), CancellationToken.None);
        Assert.True(reclassResult.Succeeded);
        Assert.Equal(UserAccountTypes.Merchant, reclassResult.Data!.AccountType);
        Assert.Equal("Maadi Appliances", reclassResult.Data.ShowroomName);
        Assert.False(reclassResult.Data.IsVerifiedMerchant);

        var verify = new VerifyMerchantHandler(db, adminCtx, Jadded.Tests.Unit.Subscriptions.SubscriptionTestKit.Resolver(db), clock);
        var verifyResult = await verify.Handle(new VerifyMerchantRequest(userId, true, "Verified showroom"), CancellationToken.None);
        Assert.True(verifyResult.Succeeded);
        Assert.True(verifyResult.Data!.IsVerifiedMerchant);

        // Self-service account deletion anonymizes PII, revokes tokens, and logs audit
        var userCtx = new TestCurrentUser(userId, "ali@jadded.eg");
        var deleteHandler = SecurityHandlers.DeleteAccount(db, userCtx.Id, clock);
        var deleteResult = await deleteHandler.Handle(new DeleteMyAccountRequest("Password123!"), CancellationToken.None);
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

    [Fact]
    public async Task RegisterHandler_CreatesHashedOtp_HandlesCooldownAndBannedUsers()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var hasher = new PasswordHasherService();
        var emailSender = new CapturingEmailSender();
        var otpService = new EmailOtpService(db, emailSender, new EmptyHeaderAccessor(), clock);
        var register = new RegisterHandler(db, hasher, otpService, new EmptyHeaderAccessor(), clock);

        // First registration creates unverified user + hashed OtpCode
        var first = await register.Handle(new RegisterRequest("First Name", "otp@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        Assert.True(first.Succeeded);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.True(first.Data!.RequiresEmailVerification);

        var firstCode = emailSender.CodesByEmail["otp@jadded.eg"];
        var otpRecord = await db.OtpCodes.SingleAsync();
        Assert.Equal(OtpChannels.Email, otpRecord.Channel);
        Assert.Equal(OtpPurposes.RegisterEmail, otpRecord.Purpose);
        Assert.NotEqual(firstCode, otpRecord.CodeHash);
        Assert.Equal(64, otpRecord.CodeHash.Length);
        Assert.Null(otpRecord.ConsumedAt);

        // Immediate re-registration hits 60s cooldown -> 429 OTP_RATE_LIMITED
        var tooSoon = await register.Handle(new RegisterRequest("Updated Name", "otp@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        Assert.False(tooSoon.Succeeded);
        Assert.Equal(HttpStatusCode.TooManyRequests, tooSoon.StatusCode);
        Assert.Equal(ApiErrorCodes.OtpRateLimited, tooSoon.ErrorCode);
        Assert.True(tooSoon.RetryAfter > 0);

        // After 61s, unverified re-registration refreshes details and sends a new OTP
        clock.Advance(TimeSpan.FromSeconds(61));
        var refreshed = await register.Handle(new RegisterRequest("Updated Name", "otp@jadded.eg", "StrongPass123!", "01112345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        Assert.True(refreshed.Succeeded);
        Assert.Equal(HttpStatusCode.Created, refreshed.StatusCode);
        var updatedUser = await db.Users.SingleAsync(x => x.Email == "otp@jadded.eg");
        Assert.Equal("Updated Name", updatedUser.FullName);
        Assert.Equal("+201112345678", updatedUser.PhoneNumber);
        Assert.Equal(2, emailSender.SendCodeCount);

        // Banned or inactive user returns 409 EMAIL_ALREADY_EXISTS
        updatedUser.IsBanned = true;
        await db.SaveChangesAsync();
        var bannedRes = await register.Handle(new RegisterRequest("Banned", "otp@jadded.eg", "StrongPass123!", "01112345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        Assert.False(bannedRes.Succeeded);
        Assert.Equal(HttpStatusCode.Conflict, bannedRes.StatusCode);
        Assert.Equal(ApiErrorCodes.EmailAlreadyExists, bannedRes.ErrorCode);
    }

    [Fact]
    public async Task LoginHandler_RequiresEmailVerification_AndRejectsEmptyPasswordHash()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var hasher = new PasswordHasherService();
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);
        var emailSender = new CapturingEmailSender();
        var otpService = new EmailOtpService(db, emailSender, new EmptyHeaderAccessor(), clock);

        var register = new RegisterHandler(db, hasher, otpService, new EmptyHeaderAccessor(), clock);
        await register.Handle(new RegisterRequest("Unverified", "unverified@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        var sendsBeforeLogin = emailSender.SendCodeCount;

        var login = SecurityHandlers.Login(db, hasher, tokenService, clock);
        var unverifiedLogin = await login.Handle(new LoginRequest("unverified@jadded.eg", "StrongPass123!"), CancellationToken.None);
        Assert.False(unverifiedLogin.Succeeded);
        Assert.Equal(HttpStatusCode.Forbidden, unverifiedLogin.StatusCode);
        Assert.Equal(ApiErrorCodes.EmailVerificationRequired, unverifiedLogin.ErrorCode);
        Assert.Equal(sendsBeforeLogin, emailSender.SendCodeCount);

        // OAuth-only user with empty PasswordHash returns 401 INVALID_CREDENTIALS
        db.Users.Add(new User
        {
            Id = Guid.NewGuid(),
            FullName = "OAuth User",
            Email = "oauth@jadded.eg",
            PasswordHash = string.Empty,
            Role = UserRoles.User,
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = clock.GetUtcNow().UtcDateTime,
            UpdatedAt = clock.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync();

        var emptyHashLogin = await login.Handle(new LoginRequest("oauth@jadded.eg", "StrongPass123!"), CancellationToken.None);
        Assert.False(emptyHashLogin.Succeeded);
        Assert.Equal(HttpStatusCode.Unauthorized, emptyHashLogin.StatusCode);
        Assert.Equal(ApiErrorCodes.InvalidCredentials, emptyHashLogin.ErrorCode);
    }

    [Fact]
    public async Task VerifyEmailOtpHandler_TracksAttempts_AndLocksOnFifthFailure()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var hasher = new PasswordHasherService();
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);
        var emailSender = new CapturingEmailSender();
        var otpService = new EmailOtpService(db, emailSender, new EmptyHeaderAccessor(), clock);

        var register = new RegisterHandler(db, hasher, otpService, new EmptyHeaderAccessor(), clock);
        await register.Handle(new RegisterRequest("Attempt User", "attempts@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        var validCode = emailSender.CodesByEmail["attempts@jadded.eg"];
        var wrongCode = validCode == "000000" ? "999999" : "000000";

        var verify = new VerifyEmailOtpHandler(db, tokenService, clock);

        for (var attempt = 1; attempt <= 4; attempt++)
        {
            var fail = await verify.Handle(new VerifyEmailOtpRequest("attempts@jadded.eg", wrongCode), CancellationToken.None);
            Assert.False(fail.Succeeded);
            Assert.Equal(HttpStatusCode.BadRequest, fail.StatusCode);
            Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, fail.ErrorCode);

            var otp = await db.OtpCodes.SingleAsync();
            Assert.Equal(attempt, otp.AttemptCount);
            Assert.Null(otp.ConsumedAt);
        }

        // 5th failed attempt locks/consumes the OTP
        var fifthFail = await verify.Handle(new VerifyEmailOtpRequest("attempts@jadded.eg", wrongCode), CancellationToken.None);
        Assert.False(fifthFail.Succeeded);
        Assert.Equal(HttpStatusCode.BadRequest, fifthFail.StatusCode);
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, fifthFail.ErrorCode);

        var lockedOtp = await db.OtpCodes.SingleAsync();
        Assert.Equal(5, lockedOtp.AttemptCount);
        Assert.NotNull(lockedOtp.ConsumedAt);

        // Even the real code is now rejected
        var afterLock = await verify.Handle(new VerifyEmailOtpRequest("attempts@jadded.eg", validCode), CancellationToken.None);
        Assert.False(afterLock.Succeeded);
        Assert.Equal(HttpStatusCode.BadRequest, afterLock.StatusCode);
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, afterLock.ErrorCode);
    }

    [Fact]
    public async Task ResendEmailOtpHandler_EnforcesCooldown_InvalidatesPriorOtp_AndPreventsEnumeration()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        await using var db = CreateInMemoryDb();
        var hasher = new PasswordHasherService();
        var tokenService = new JwtTokenService(Options.Create(new AuthOptions()), clock);
        var emailSender = new CapturingEmailSender();
        var otpService = new EmailOtpService(db, emailSender, new EmptyHeaderAccessor(), clock);

        var register = new RegisterHandler(db, hasher, otpService, new EmptyHeaderAccessor(), clock);
        await register.Handle(new RegisterRequest("Resend User", "resend@jadded.eg", "StrongPass123!", "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);
        var firstCode = emailSender.CodesByEmail["resend@jadded.eg"];

        var resend = new ResendEmailOtpHandler(db, otpService);

        // Immediate resend -> 429 OTP_RATE_LIMITED
        var tooSoon = await resend.Handle(new ResendEmailOtpRequest("resend@jadded.eg"), CancellationToken.None);
        Assert.False(tooSoon.Succeeded);
        Assert.Equal(HttpStatusCode.TooManyRequests, tooSoon.StatusCode);
        Assert.Equal(ApiErrorCodes.OtpRateLimited, tooSoon.ErrorCode);
        Assert.True(tooSoon.RetryAfter > 0);

        // Unknown email -> generic 200 OK without sending email
        var sendsBeforeUnknown = emailSender.SendCodeCount;
        var unknown = await resend.Handle(new ResendEmailOtpRequest("unknown@jadded.eg"), CancellationToken.None);
        Assert.True(unknown.Succeeded);
        Assert.Equal(HttpStatusCode.OK, unknown.StatusCode);
        Assert.True(unknown.Data!.Sent);
        Assert.Equal(sendsBeforeUnknown, emailSender.SendCodeCount);

        // Advance 61s -> resend succeeds, invalidates prior OTP, sends new code
        clock.Advance(TimeSpan.FromSeconds(61));
        var okResend = await resend.Handle(new ResendEmailOtpRequest("resend@jadded.eg"), CancellationToken.None);
        Assert.True(okResend.Succeeded);
        Assert.Equal(HttpStatusCode.OK, okResend.StatusCode);
        var newCode = emailSender.CodesByEmail["resend@jadded.eg"];

        var otps = await db.OtpCodes.OrderBy(x => x.CreatedAt).ToListAsync();
        Assert.Equal(2, otps.Count);
        Assert.NotNull(otps[0].ConsumedAt);
        Assert.Null(otps[1].ConsumedAt);

        // Verify with new code succeeds, and resend for already-verified email returns generic 200 without sending
        var verify = new VerifyEmailOtpHandler(db, tokenService, clock);
        var verified = await verify.Handle(new VerifyEmailOtpRequest("resend@jadded.eg", newCode), CancellationToken.None);
        Assert.True(verified.Succeeded);

        var sendsBeforeVerifiedResend = emailSender.SendCodeCount;
        var verifiedResend = await resend.Handle(new ResendEmailOtpRequest("resend@jadded.eg"), CancellationToken.None);
        Assert.True(verifiedResend.Succeeded);
        Assert.Equal(HttpStatusCode.OK, verifiedResend.StatusCode);
        Assert.Equal(sendsBeforeVerifiedResend, emailSender.SendCodeCount);
        Assert.NotEqual(string.Empty, firstCode);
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

    private sealed class EmptyHeaderAccessor : IRequestHeaderAccessor
    {
        public string? GetHeader(string name) => null;
        public void SetResponseHeader(string name, string value) { }
    }

    private sealed class CapturingEmailSender : IEmailSender
    {
        public Dictionary<string, string> CodesByEmail { get; } = new(StringComparer.OrdinalIgnoreCase);
        public int SendCodeCount { get; private set; }

        public Task SendAsync(EmailMessage message, CancellationToken ct = default) => Task.CompletedTask;

        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default)
        {
            CodesByEmail[toEmail] = code;
            SendCodeCount++;
            return Task.CompletedTask;
        }
    }

    private sealed class NoOpAccessTokenStateCheck : IAccessTokenStateCheck
    {
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(AccessTokenState.Active);
        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);
        public void InvalidateUser(Guid userId) { }
    }
}
