using Jadded.Application.Features.Config;
using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Integrations;
using Jadded.Application.Notifications;
using Jadded.Domain.Commons;
using Jadded.Domain.Listings;
using Jadded.Domain.Users;
using Jadded.Infrastructure.Security;
using Jadded.Persistence.Context;
using Jadded.Persistence.Security;

namespace Jadded.Tests.Unit.Security;

public sealed class AccountProtectionTests
{
    private const string Password = "StrongPass123!";
    private const string Email = "owner@jadded.eg";
    private const string Phone = "+201012345678";

    // ---- phone uniqueness ----

    [Theory]
    [InlineData("\u0660\u0661\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668")]
    [InlineData("\u06F0\u06F1\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8")]
    [InlineData("+20\u0661\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668")]
    [InlineData(" 01012345678 ")]
    public void Phone_UnicodeDigitsNormaliseToTheSameNumber(string input)
    {
        Assert.True(EgyptianPhoneHelper.IsValid(input));
        Assert.Equal(Phone, EgyptianPhoneHelper.Normalize(input));
    }

    [Theory]
    [InlineData("verified-email", false)]
    [InlineData("verified-phone", false)]
    [InlineData("banned", false)]
    [InlineData("fresh-unverified", false)]
    [InlineData("stale-unverified", true)]
    [InlineData("deleted", true)]
    public async Task Register_RefusesAPhoneHeldByAnotherAccount_ExceptAnAbandonedOne(string holderKind, bool allowed)
    {
        using var kit = new Kit();
        var holder = await kit.AddUserAsync("holder@jadded.eg", u =>
        {
            u.PhoneNumber = Phone;
            u.IsEmailVerified = holderKind == "verified-email";
            u.IsPhoneVerified = holderKind == "verified-phone";
            u.IsBanned = holderKind == "banned";
            u.IsDeleted = holderKind == "deleted";
            if (holderKind != "fresh-unverified")
            {
                u.UpdatedAt = u.CreatedAt = kit.Now.AddHours(-25);
            }
        });

        var result = await kit.RegisterAsync("new@jadded.eg", "01012345678");

        Assert.Equal(allowed, result.Succeeded);
        if (!allowed)
        {
            Assert.Equal(HttpStatusCode.Conflict, result.StatusCode);
            Assert.Equal(ApiErrorCodes.PhoneAlreadyInUse, result.ErrorCode);
            Assert.Equal(Phone, holder.PhoneNumber);
        }
        else if (holderKind == "stale-unverified")
        {
            Assert.Null(holder.PhoneNumber);
        }
    }

    [Fact]
    public async Task Register_AgainWithTheSameUnverifiedEmail_KeepsItsOwnPhone()
    {
        using var kit = new Kit();
        Assert.True((await kit.RegisterAsync(Email, "01012345678")).Succeeded);
        kit.Clock.Advance(TimeSpan.FromSeconds(61));

        Assert.True((await kit.RegisterAsync(Email, "01012345678")).Succeeded);
    }

    [Theory]
    [InlineData("ux_users_phone_active", ApiErrorCodes.PhoneAlreadyInUse)]
    [InlineData("ux_users_email_active", ApiErrorCodes.EmailAlreadyExists)]
    public async Task Register_MapsARaceOnTheUniqueIndexToTheRightCode(string constraint, string code)
    {
        using var kit = new Kit(new UniqueViolationInterceptor(constraint));

        var result = await kit.RegisterAsync(Email, "01012345678");

        Assert.Equal(HttpStatusCode.Conflict, result.StatusCode);
        Assert.Equal(code, result.ErrorCode);
    }

    [Fact]
    public async Task UpdateProfile_RefusesATakenPhone_AndAllowsKeepingOnesOwn()
    {
        using var kit = new Kit();
        await kit.AddUserAsync("holder@jadded.eg", u => u.PhoneNumber = Phone);
        var caller = await kit.AddUserAsync(Email, u => u.PhoneNumber = "+201111111111");
        var handler = new UpdateProfileHandler(kit.Db, new TestUser(caller.Id), kit.Clock);

        var taken = await handler.Handle(
            new UpdateProfileRequest("Ali", "01012345678", UserAccountTypes.Individual, null), CancellationToken.None);
        var own = await handler.Handle(
            new UpdateProfileRequest("Ali", "01111111111", UserAccountTypes.Individual, null), CancellationToken.None);

        Assert.Equal(ApiErrorCodes.PhoneAlreadyInUse, taken.ErrorCode);
        Assert.True(own.Succeeded);
        Assert.Equal("+201111111111", caller.PhoneNumber);
    }

    // ---- refresh token reuse ----

    [Theory]
    [InlineData(30, HttpStatusCode.Conflict, ApiErrorCodes.RefreshAlreadyRotated, false)]
    [InlineData(31, HttpStatusCode.Unauthorized, ApiErrorCodes.InvalidRefreshToken, true)]
    public async Task Refresh_ReuseOfARotatedToken_RevokesEverythingOnlyAfterTheGrace(
        int seconds, HttpStatusCode status, string code, bool revoked)
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync(Email);
        var stolen = (await kit.LoginAsync(Email, Password)).Data!.RefreshToken;
        await kit.LoginAsync(Email, Password);
        Assert.True((await kit.RefreshAsync(stolen)).Succeeded);
        kit.Db.DevicePushTokens.Add(new DevicePushToken { Id = Guid.NewGuid(), UserId = user.Id, Token = "ExponentPushToken[a]" });
        await kit.Db.SaveChangesAsync();
        kit.Clock.Advance(TimeSpan.FromSeconds(seconds));

        var replay = await kit.RefreshAsync(stolen);

        Assert.Equal(status, replay.StatusCode);
        Assert.Equal(code, replay.ErrorCode);
        var live = await kit.Db.RefreshTokens.CountAsync(t => t.RevokedAt == null);
        Assert.Equal(revoked ? 0 : 2, live);
        Assert.Equal(revoked ? 0 : 1, await kit.Db.DevicePushTokens.CountAsync());
        Assert.Equal(revoked, await kit.Db.AuditLogs.AnyAsync(a => a.Action == "REFRESH_TOKEN_REUSE"));
    }

    [Fact]
    public async Task Refresh_ATokenRevokedWithoutReplacement_DoesNotSignOutOtherSessions()
    {
        using var kit = new Kit();
        await kit.AddUserAsync(Email);
        var loggedOut = (await kit.LoginAsync(Email, Password)).Data!.RefreshToken;
        await kit.LoginAsync(Email, Password);
        (await kit.Db.RefreshTokens.SingleAsync(t => t.TokenHash == kit.Tokens.HashRefreshToken(loggedOut))).RevokedAt = kit.Now;
        await kit.Db.SaveChangesAsync();
        kit.Clock.Advance(TimeSpan.FromMinutes(5));

        var result = await kit.RefreshAsync(loggedOut);

        Assert.Equal(HttpStatusCode.Unauthorized, result.StatusCode);
        Assert.Equal(1, await kit.Db.RefreshTokens.CountAsync(t => t.RevokedAt == null));
    }

    // ---- throttle ----

    [Fact]
    public async Task Throttle_BlocksAfterFive_GrowsTheDelay_AndCapsAtFifteenMinutes()
    {
        using var kit = new Kit();
        for (var i = 0; i < 5; i++)
        {
            Assert.Null(await kit.ReserveAsync("1.1.1.1"));
        }

        foreach (var seconds in new[] { 60, 120, 240, 480 })
        {
            var wait = await kit.ReserveAsync("1.1.1.1");
            Assert.Equal(TimeSpan.FromSeconds(seconds), wait);

            // A refused attempt is not counted, so the block does not move.
            Assert.Equal(wait, await kit.ReserveAsync("1.1.1.1"));
            kit.Clock.Advance(wait!.Value);
            Assert.Null(await kit.ReserveAsync("1.1.1.1"));
        }

        Assert.Equal(TimeSpan.FromSeconds(900), await kit.ReserveAsync("1.1.1.1"));
        kit.Clock.Advance(TimeSpan.FromSeconds(900));

        // Fifteen quiet minutes start the count again.
        for (var i = 0; i < 5; i++)
        {
            Assert.Null(await kit.ReserveAsync("1.1.1.1"));
        }
    }

    [Fact]
    public async Task Throttle_OneAddressCannotLockOthersOut_ButManyAddressesTripTheSharedCounter()
    {
        using var kit = new Kit();
        for (var i = 0; i < 12; i++)
        {
            await kit.ReserveAsync("6.6.6.6");
        }

        Assert.NotNull(await kit.ReserveAsync("6.6.6.6"));
        Assert.Null(await kit.ReserveAsync("7.7.7.7"));

        // 5 from the first address + 1 + 14 more = 20 for the email.
        for (var i = 0; i < 14; i++)
        {
            Assert.Null(await kit.ReserveAsync($"10.0.0.{i}"));
        }

        Assert.Equal(TimeSpan.FromSeconds(60), await kit.ReserveAsync("10.0.1.1"));

        await kit.Throttle.ResetAsync(ThrottleScopes.Login, Email, null);
        Assert.Null(await kit.ReserveAsync("6.6.6.6"));
    }

    [Fact]
    public async Task Throttle_ParallelAttemptsCannotAllPass()
    {
        using var kit = new Kit();

        var results = await Task.WhenAll(Enumerable.Range(0, 20).Select(_ => Task.Run(() => kit.ReserveAsync("2.2.2.2"))));

        Assert.Equal(5, results.Count(wait => wait is null));
    }

    [Theory]
    [InlineData(Email)]
    [InlineData("nobody@jadded.eg")]
    public async Task Login_ThrottlesKnownAndUnknownEmailsAlike(string email)
    {
        using var kit = new Kit();
        await kit.AddUserAsync(Email);
        for (var i = 0; i < 5; i++)
        {
            Assert.Equal(ApiErrorCodes.InvalidCredentials, (await kit.LoginAsync(email, "Wrong12345")).ErrorCode);
        }

        var refused = await kit.LoginAsync(email, Password);

        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.Equal(ApiErrorCodes.TooManyAttempts, refused.ErrorCode);
        Assert.Equal(60, refused.RetryAfter);
    }

    [Fact]
    public async Task Login_ACorrectPasswordClearsTheCounter()
    {
        using var kit = new Kit();
        await kit.AddUserAsync(Email);
        for (var i = 0; i < 4; i++)
        {
            await kit.LoginAsync(Email, "Wrong12345");
        }

        Assert.True((await kit.LoginAsync(Email, Password)).Succeeded);

        for (var i = 0; i < 5; i++)
        {
            Assert.Equal(ApiErrorCodes.InvalidCredentials, (await kit.LoginAsync(email: Email, password: "Wrong12345")).ErrorCode);
        }
    }

    // ---- password change ----

    [Fact]
    public async Task ChangePassword_RemovesPushTokens_AndThrottlesWrongCurrentPasswords()
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync(Email);
        kit.Db.DevicePushTokens.Add(new DevicePushToken { Id = Guid.NewGuid(), UserId = user.Id, Token = "ExponentPushToken[b]" });
        await kit.Db.SaveChangesAsync();
        var handler = new ChangePasswordHandler(
            kit.Db, new TestUser(user.Id), kit.Hasher, kit.Tokens, new RecordingState(),
            new PasswordChangedNotifier(kit.Db, new QuietEmail(), NullLogger<PasswordChangedNotifier>.Instance),
            kit.Throttle, new NoLock(), SecurityHandlers.PostCommit(), kit.Clock);

        Assert.True((await handler.Handle(new ChangePasswordRequest(Password, "Another789x"), CancellationToken.None)).Succeeded);
        Assert.Empty(kit.Db.DevicePushTokens);

        for (var i = 0; i < 5; i++)
        {
            await handler.Handle(new ChangePasswordRequest("Wrong12345", "Another000x"), CancellationToken.None);
        }

        var refused = await handler.Handle(new ChangePasswordRequest("Another789x", "Another000x"), CancellationToken.None);
        Assert.Equal(ApiErrorCodes.TooManyAttempts, refused.ErrorCode);
    }

    // ---- account deletion ----

    [Theory]
    [InlineData("nothing", HttpStatusCode.BadRequest, ApiErrorCodes.ReauthRequired)]
    [InlineData("wrong-password", HttpStatusCode.BadRequest, ApiErrorCodes.PasswordCurrentInvalid)]
    [InlineData("social-only-password", HttpStatusCode.BadRequest, ApiErrorCodes.ReauthRequired)]
    [InlineData("old-token", HttpStatusCode.Forbidden, ApiErrorCodes.ReauthFailed)]
    [InlineData("no-issued-at", HttpStatusCode.Forbidden, ApiErrorCodes.ReauthFailed)]
    [InlineData("foreign-token", HttpStatusCode.Forbidden, ApiErrorCodes.ReauthFailed)]
    [InlineData("invalid-token", HttpStatusCode.Forbidden, ApiErrorCodes.ReauthFailed)]
    [InlineData("unknown-provider", HttpStatusCode.Forbidden, ApiErrorCodes.ReauthFailed)]
    [InlineData("admin", HttpStatusCode.Forbidden, ApiErrorCodes.AdminSelfDeleteNotAllowed)]
    [InlineData("password", HttpStatusCode.NoContent, null)]
    [InlineData("token", HttpStatusCode.NoContent, null)]
    public async Task Delete_RequiresAFreshProof(string proof, HttpStatusCode status, string? code)
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync(Email, u =>
        {
            u.Role = proof == "admin" ? UserRoles.Admin : UserRoles.User;
            if (proof == "social-only-password")
            {
                u.PasswordHash = string.Empty;
            }
        });
        kit.Db.UserExternalLogins.Add(new UserExternalLogin
        {
            Id = Guid.NewGuid(), UserId = user.Id, Provider = ExternalAuthProviders.Google, ProviderSubject = "sub-1", ProviderEmail = Email,
        });
        await kit.Db.SaveChangesAsync();
        var verifier = new FakeIdentityVerifier
        {
            Claims = proof == "invalid-token"
                ? null
                : new ExternalIdentityClaims(
                    "google",
                    proof == "foreign-token" ? "someone-else" : "sub-1",
                    Email,
                    true,
                    "Owner",
                    proof switch
                    {
                        "no-issued-at" => null,
                        "old-token" => kit.Clock.GetUtcNow().AddMinutes(-11),
                        _ => kit.Clock.GetUtcNow().AddMinutes(-10),
                    }),
        };
        var request = proof switch
        {
            "nothing" => new DeleteMyAccountRequest(),
            "wrong-password" => new DeleteMyAccountRequest("Wrong12345"),
            "social-only-password" or "password" or "admin" => new DeleteMyAccountRequest(Password),
            "unknown-provider" => new DeleteMyAccountRequest(Provider: "facebook", IdToken: "t"),
            _ => new DeleteMyAccountRequest(Provider: "google", IdToken: "t"),
        };

        var result = await kit.DeleteAsync(user.Id, request, verifier);

        Assert.Equal(status, result.StatusCode);
        if (code is not null)
        {
            Assert.Equal(code, result.ErrorCode);
            Assert.False(user.IsDeleted);
        }
    }

    [Theory]
    [InlineData(false, 0)]
    [InlineData(true, 30)]
    public async Task Delete_ClearsPersonalData_AndQueuesEveryFolder(bool openReport, int holdDays)
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync(Email, u =>
        {
            u.SignupUtmSource = "facebook";
            u.SignupLandingPath = "/x";
        });
        var listingId = Guid.NewGuid();
        kit.Db.Listings.Add(new Listing { Id = listingId, SellerId = user.Id, Title = "Fridge", IsDeleted = true });
        if (openReport)
        {
            kit.Db.ListingReports.Add(new ListingReport { Id = Guid.NewGuid(), ListingId = listingId, Status = ListingReportStatuses.Open });
        }

        kit.Db.OtpCodes.Add(new OtpCode { Id = Guid.NewGuid(), UserId = user.Id, Destination = Email, ConsumedAt = kit.Now, IsDeleted = true });
        kit.Db.UserExternalLogins.Add(new UserExternalLogin
        {
            Id = Guid.NewGuid(), UserId = user.Id, Provider = "google", ProviderSubject = "s", ProviderEmail = Email,
        });
        await kit.Db.SaveChangesAsync();

        Assert.True((await kit.DeleteAsync(user.Id, new DeleteMyAccountRequest(Password))).Succeeded);

        Assert.Null(user.SignupUtmSource);
        Assert.Null(user.SignupLandingPath);
        Assert.Equal(string.Empty, (await kit.Db.OtpCodes.IgnoreQueryFilters().SingleAsync()).Destination);
        Assert.Null((await kit.Db.UserExternalLogins.IgnoreQueryFilters().SingleAsync()).ProviderEmail);
        var queued = await kit.Db.PendingFileDeletions.OrderBy(x => x.StorageKey).ToListAsync();
        Assert.Equal(
            [$"avatars/{user.Id:N}/", $"listings/{user.Id:N}/", $"payment-proofs/{user.Id:N}/", $"videos/{user.Id:N}/"],
            queued.Select(x => x.StorageKey));
        Assert.All(queued, x =>
        {
            Assert.True(x.IsPrefix);
            Assert.Equal(kit.Now.AddDays(holdDays), x.NotBefore);
        });
    }

    // ---- kit ----

    private sealed class Kit : IDisposable
    {
        private readonly ServiceProvider _services;

        public Kit(IInterceptor? interceptor = null)
        {
            var name = $"protection-{Guid.NewGuid():N}";
            var options = new DbContextOptionsBuilder<ApplicationDBContext>().UseInMemoryDatabase(name);
            if (interceptor is not null)
            {
                options.AddInterceptors(interceptor);
            }

            Db = new ApplicationDBContext(options.Options);
            _services = new ServiceCollection()
                .AddDbContext<ApplicationDBContext>(o => o.UseInMemoryDatabase(name))
                .AddScoped<IApplicationDBContext>(sp => sp.GetRequiredService<ApplicationDBContext>())
                .BuildServiceProvider();
            Throttle = new AuthThrottleStore(_services.GetRequiredService<IServiceScopeFactory>(), Clock);
            Tokens = new JwtTokenService(Options.Create(new AuthOptions()), Clock);
        }

        public FakeTimeProvider Clock { get; } = new(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        public DateTime Now => Clock.GetUtcNow().UtcDateTime;
        public ApplicationDBContext Db { get; }
        public PasswordHasherService Hasher { get; } = new();
        public JwtTokenService Tokens { get; }
        public AuthThrottleStore Throttle { get; }

        public async Task<User> AddUserAsync(string email, Action<User>? configure = null)
        {
            var user = new User
            {
                Id = Guid.NewGuid(),
                FullName = "Protected User",
                Email = email,
                PasswordHash = Hasher.HashPassword(Password),
                Role = UserRoles.User,
                IsActive = true,
                IsEmailVerified = true,
                CreatedAt = Now,
                UpdatedAt = Now,
            };
            configure?.Invoke(user);
            Db.Users.Add(user);
            await Db.SaveChangesAsync();
            return user;
        }

        public Task<TimeSpan?> ReserveAsync(string ip) => Throttle.ReserveAsync(ThrottleScopes.Login, Email, ip);

        public Task<Jadded.Application.Common.Bases.Response<RegisterResponse>> RegisterAsync(string email, string phone) =>
            new RegisterHandler(
                    Db,
                    Hasher,
                    new EmailOtpService(Db, new QuietEmail(), new NullRequestHeaderAccessor(), Clock),
                    new NullRequestHeaderAccessor(),
                    Clock)
                .Handle(new RegisterRequest("Ali Hassan", email, Password, phone, AcceptedTermsVersion: LegalDocuments.CurrentVersion), CancellationToken.None);

        public Task<Jadded.Application.Common.Bases.Response<AuthResponse>> LoginAsync(string email, string password) =>
            new LoginHandler(Db, Hasher, Tokens, Throttle, new TestUser(Guid.Empty, "9.9.9.9"), Clock)
                .Handle(new LoginRequest(email, password), CancellationToken.None);

        public Task<Jadded.Application.Common.Bases.Response<AuthResponse>> RefreshAsync(string token) =>
            SecurityHandlers.Refresh(Db, Tokens, Clock).Handle(new RefreshTokenRequest(token), CancellationToken.None);

        public Task<Jadded.Application.Common.Bases.Response<MediatR.Unit>> DeleteAsync(
            Guid userId, DeleteMyAccountRequest request, IExternalIdentityVerifier? verifier = null) =>
            SecurityHandlers.DeleteAccount(Db, userId, Clock, Hasher, verifier, Throttle).Handle(request, CancellationToken.None);

        public void Dispose()
        {
            Db.Dispose();
            _services.Dispose();
        }
    }

    private sealed class RecordingState : IAccessTokenStateCheck
    {
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) =>
            Task.FromResult(AccessTokenState.Active);

        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);

        public void InvalidateUser(Guid userId)
        {
        }
    }

    private sealed class QuietEmail : IEmailSender
    {
        public Task SendAsync(EmailMessage message, CancellationToken ct = default) => Task.CompletedTask;

        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default) =>
            Task.CompletedTask;
    }

    private sealed class UniqueViolationInterceptor(string constraint) : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default) =>
            throw new DbUpdateException("duplicate", new FakePostgresException(constraint));
    }

    private sealed class FakePostgresException(string constraintName) : Exception
    {
        public string SqlState { get; } = "23505";
        public string ConstraintName => constraintName;
    }
}
