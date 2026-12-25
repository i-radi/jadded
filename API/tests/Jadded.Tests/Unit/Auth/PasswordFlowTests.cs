using Jadded.Application.Features.Config;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Notifications;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;
using Jadded.Infrastructure.Security;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Security;

namespace Jadded.Tests.Unit.Auth;

public sealed class PasswordFlowTests
{
    private const string Email = "pw@jadded.eg";
    private const string OldPassword = "OldPass123";
    private const string NewPassword = "NewPass456";

    [Theory]
    [InlineData(true, true)]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task Forgot_SendsResetCode_ForVerifiedUnverifiedAndSocialOnlyAccounts(bool verified, bool hasPassword)
    {
        using var kit = new Kit();
        await kit.AddUserAsync(u =>
        {
            u.IsEmailVerified = verified;
            if (!hasPassword)
            {
                u.PasswordHash = string.Empty;
            }
        });

        var result = await kit.ForgotAsync("  PW@jadded.eg ");

        Assert.Equal(HttpStatusCode.OK, result.StatusCode);
        Assert.True(result.Data!.Sent);
        Assert.Equal(60, result.Data.CooldownSeconds);
        Assert.Equal(EmailCodePurpose.PasswordReset, Assert.Single(kit.Emails.Codes).Purpose);
        var otp = await kit.Db.OtpCodes.SingleAsync();
        Assert.Equal((OtpChannels.Email, OtpPurposes.ResetPassword), (otp.Channel, otp.Purpose));
    }

    [Theory]
    [InlineData("unknown")]
    [InlineData("banned")]
    [InlineData("inactive")]
    [InlineData("deleted")]
    public async Task Forgot_AnswersOkWithoutSending_ForAccountsThatCannotReset(string scenario)
    {
        using var kit = new Kit();
        if (scenario != "unknown")
        {
            await kit.AddUserAsync(u =>
            {
                u.IsBanned = scenario == "banned";
                u.IsActive = scenario != "inactive";
                u.IsDeleted = scenario == "deleted";
            });
        }

        var result = await kit.ForgotAsync(Email);

        Assert.Equal(HttpStatusCode.OK, result.StatusCode);
        Assert.True(result.Data!.Sent);
        Assert.Empty(kit.Emails.Codes);
        Assert.Empty(kit.Db.OtpCodes);
    }

    [Fact]
    public async Task Forgot_AppliesCooldownAndHourlyCapSilently_SeparatelyFromRegistrationCodes()
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync();

        // Registration codes must not count against the reset limits.
        await kit.Otp.PrepareOtpAsync(user, OtpPurposes.RegisterEmail, CancellationToken.None);
        await kit.Db.SaveChangesAsync();

        await kit.ForgotAsync(Email);
        var tooSoon = await kit.ForgotAsync(Email);
        Assert.Equal(HttpStatusCode.OK, tooSoon.StatusCode);
        Assert.Single(kit.Emails.Codes);

        for (var i = 0; i < 6; i++)
        {
            kit.Clock.Advance(TimeSpan.FromSeconds(61));
            Assert.Equal(HttpStatusCode.OK, (await kit.ForgotAsync(Email)).StatusCode);
        }

        Assert.Equal(EmailOtpService.MaxSendsPerHour, kit.Emails.Codes.Count);
        Assert.Equal(1, await kit.Db.OtpCodes.CountAsync(x => x.Purpose == OtpPurposes.ResetPassword && x.ConsumedAt == null));
    }

    [Fact]
    public async Task Forgot_AnswersOk_WhenTheEmailCannotBeSent()
    {
        using var kit = new Kit();
        await kit.AddUserAsync();
        kit.Emails.Fail = true;

        Assert.Equal(HttpStatusCode.OK, (await kit.ForgotAsync(Email)).StatusCode);
    }

    [Fact]
    public async Task Reset_ReplacesPassword_VerifiesEmail_ConsumesCodes_AndRevokesEverySession()
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync();
        var login = await kit.LoginAsync(OldPassword);
        await kit.LoginAsync(OldPassword);
        user.IsEmailVerified = false;
        await kit.Db.SaveChangesAsync();

        await kit.ForgotAsync(Email);
        var result = await kit.ResetAsync(kit.Emails.LastCode, NewPassword);

        Assert.Equal(HttpStatusCode.OK, result.StatusCode);
        Assert.True(result.Data!.Reset);
        Assert.True(user.IsEmailVerified);
        Assert.All(kit.Db.RefreshTokens, t => Assert.NotNull(t.RevokedAt));
        Assert.All(kit.Db.OtpCodes, o => Assert.NotNull(o.ConsumedAt));
        Assert.Equal([user.Id], kit.TokenState.Invalidated);
        Assert.Contains(kit.Db.AuditLogs, a => a.Action == "PASSWORD_RESET");
        Assert.Equal(Email, Assert.Single(kit.Emails.Messages).To);

        var refresh = SecurityHandlers.Refresh(kit.Db, kit.Tokens, kit.Clock);
        Assert.False((await refresh.Handle(new RefreshTokenRequest(login.Data!.RefreshToken), CancellationToken.None)).Succeeded);
        Assert.Equal(ApiErrorCodes.InvalidCredentials, (await kit.LoginAsync(OldPassword)).ErrorCode);
        Assert.True((await kit.LoginAsync(NewPassword)).Succeeded);

        // The code is single use.
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await kit.ResetAsync(kit.Emails.LastCode, "Another789")).ErrorCode);
    }

    [Fact]
    public async Task Reset_GivesASocialOnlyAccountItsFirstPassword_EvenWhenTheNoticeEmailFails()
    {
        using var kit = new Kit();
        await kit.AddUserAsync(u => u.PasswordHash = string.Empty);
        await kit.ForgotAsync(Email);
        kit.Emails.Fail = true;

        var result = await kit.ResetAsync(kit.Emails.LastCode, NewPassword);

        Assert.True(result.Succeeded);
        var login = await kit.LoginAsync(NewPassword);
        Assert.True(login.Data!.User.HasPassword);
    }

    [Fact]
    public async Task Reset_CountsWrongCodes_AndTheFifthKillsTheCode()
    {
        using var kit = new Kit();
        await kit.AddUserAsync();
        await kit.ForgotAsync(Email);
        var code = kit.Emails.LastCode;
        var wrong = code == "000000" ? "999999" : "000000";

        for (var attempt = 1; attempt <= 5; attempt++)
        {
            var fail = await kit.ResetAsync(wrong, NewPassword);
            Assert.Equal(HttpStatusCode.BadRequest, fail.StatusCode);
            Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, fail.ErrorCode);

            var otp = await kit.Db.OtpCodes.AsNoTracking().SingleAsync();
            Assert.Equal(attempt, otp.AttemptCount);
            Assert.Equal(attempt == 5, otp.ConsumedAt is not null);
        }

        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await kit.ResetAsync(code, NewPassword)).ErrorCode);
        Assert.True((await kit.LoginAsync(OldPassword)).Succeeded);
    }

    [Theory]
    [InlineData("expired")]
    [InlineData("banned")]
    [InlineData("inactive")]
    [InlineData("unknown")]
    public async Task Reset_RefusesGenerically(string scenario)
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync();
        await kit.ForgotAsync(Email);
        var oldHash = user.PasswordHash;
        if (scenario == "expired")
        {
            kit.Clock.Advance(TimeSpan.FromSeconds(EmailOtpService.ExpiresInSeconds));
        }

        user.IsBanned = scenario == "banned";
        user.IsActive = scenario != "inactive";
        await kit.Db.SaveChangesAsync();

        var email = scenario == "unknown" ? "nobody@jadded.eg" : Email;
        var result = await kit.ResetAsync(kit.Emails.LastCode, NewPassword, email);

        Assert.Equal(HttpStatusCode.BadRequest, result.StatusCode);
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, result.ErrorCode);
        Assert.Equal(oldHash, user.PasswordHash);
    }

    [Fact]
    public async Task Reset_DoesNotAcceptARegistrationCode()
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync();
        var code = await kit.Otp.PrepareOtpAsync(user, OtpPurposes.RegisterEmail, CancellationToken.None);
        await kit.Db.SaveChangesAsync();

        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await kit.ResetAsync(code, NewPassword)).ErrorCode);
    }

    [Theory]
    [InlineData("WrongPass123", NewPassword, false, HttpStatusCode.BadRequest, ApiErrorCodes.PasswordCurrentInvalid)]
    [InlineData(OldPassword, OldPassword, false, HttpStatusCode.BadRequest, ApiErrorCodes.PasswordSameAsCurrent)]
    [InlineData(OldPassword, NewPassword, true, HttpStatusCode.Conflict, ApiErrorCodes.PasswordNotSet)]
    public async Task Change_Refuses(string current, string next, bool socialOnly, HttpStatusCode status, string errorCode)
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync(u =>
        {
            if (socialOnly)
            {
                u.PasswordHash = string.Empty;
            }
        });
        var oldHash = user.PasswordHash;

        var result = await kit.ChangeAsync(user.Id, current, next);

        Assert.Equal(status, result.StatusCode);
        Assert.Equal(errorCode, result.ErrorCode);
        Assert.Equal(oldHash, user.PasswordHash);
        Assert.Empty(kit.Emails.Messages);
    }

    [Fact]
    public async Task Change_RevokesOtherSessions_AndReturnsAWorkingPair()
    {
        using var kit = new Kit();
        var user = await kit.AddUserAsync();
        var otherDevice = await kit.LoginAsync(OldPassword);
        await kit.ForgotAsync(Email);
        var pendingResetCode = kit.Emails.LastCode;

        var result = await kit.ChangeAsync(user.Id, OldPassword, NewPassword);

        Assert.Equal(HttpStatusCode.OK, result.StatusCode);
        Assert.True(result.Data!.User.HasPassword);
        Assert.Single(await kit.Db.RefreshTokens.Where(t => t.RevokedAt == null).ToListAsync());
        Assert.Contains(kit.Db.AuditLogs, a => a.Action == "PASSWORD_CHANGED");
        Assert.Equal([user.Id], kit.TokenState.Invalidated);
        Assert.Single(kit.Emails.Messages);

        var refresh = SecurityHandlers.Refresh(kit.Db, kit.Tokens, kit.Clock);
        Assert.False((await refresh.Handle(new RefreshTokenRequest(otherDevice.Data!.RefreshToken), CancellationToken.None)).Succeeded);
        Assert.True((await refresh.Handle(new RefreshTokenRequest(result.Data.RefreshToken), CancellationToken.None)).Succeeded);
        Assert.False((await kit.LoginAsync(OldPassword)).Succeeded);
        Assert.True((await kit.LoginAsync(NewPassword)).Succeeded);
        Assert.Equal(ApiErrorCodes.OtpInvalidOrExpired, (await kit.ResetAsync(pendingResetCode, "Another789")).ErrorCode);
    }

    [Theory]
    [InlineData("Abcdef12", true)]
    [InlineData("Abcde12", false)]
    [InlineData("abcdefg1", false)]
    [InlineData("Abcdefgh", false)]
    [InlineData("\u00C9bcdefg1", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public async Task PasswordRule_IsTheSameForRegisterResetAndChange(string? password, bool valid)
    {
        var register = await new RegisterRequestValidator().ValidateAsync(
            new RegisterRequest("Ali", Email, password!, "01012345678", AcceptedTermsVersion: LegalDocuments.CurrentVersion));
        var reset = await new ResetPasswordRequestValidator().ValidateAsync(
            new ResetPasswordRequest(Email, "123456", password!));
        var change = await new ChangePasswordRequestValidator().ValidateAsync(
            new ChangePasswordRequest(OldPassword, password!));

        Assert.Equal(valid, register.IsValid);
        Assert.Equal(valid, reset.IsValid);
        Assert.Equal(valid, change.IsValid);
    }

    [Theory]
    [InlineData(128, true)]
    [InlineData(129, false)]
    public async Task PasswordRule_CapsTheLength(int length, bool valid)
    {
        var result = await new ChangePasswordRequestValidator().ValidateAsync(
            new ChangePasswordRequest(OldPassword, "A1" + new string('a', length - 2)));

        Assert.Equal(valid, result.IsValid);
    }

    [Fact]
    public async Task HttpPipeline_ForgotResetLoginAndChange_Work_AndHasPasswordIsReturned()
    {
        await using var factory = new AuthEndToEndHttpTests.InMemoryAuthApiFactory();
        using var client = factory.CreateClient();
        const string admin = "admin@jadded.eg";

        var unknown = await client.PostAsJsonAsync("/api/auth/password/forgot", new { email = "nobody@jadded.eg" });
        Assert.Equal(HttpStatusCode.OK, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/auth/password/forgot", new { email = "nope" })).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/password/forgot", new { email = admin })).StatusCode);
        var reset = await client.PostAsJsonAsync(
            "/api/auth/password/reset",
            new { email = admin, code = factory.EmailSender.CodesByEmail[admin], newPassword = NewPassword });
        Assert.Equal(HttpStatusCode.OK, reset.StatusCode);
        Assert.True((await reset.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("reset").GetBoolean());

        var login = await client.PostAsJsonAsync("/api/auth/login", new { email = admin, password = NewPassword });
        var data = (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data");
        Assert.True(data.GetProperty("user").GetProperty("hasPassword").GetBoolean());

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync("/api/auth/password/change", new { currentPassword = NewPassword, newPassword = OldPassword })).StatusCode);

        var oldToken = data.GetProperty("accessToken").GetString();
        using var changeRequest = new HttpRequestMessage(HttpMethod.Post, "/api/auth/password/change")
        {
            Content = JsonContent.Create(new { currentPassword = NewPassword, newPassword = OldPassword }),
        };
        changeRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", oldToken);
        var change = await client.SendAsync(changeRequest);
        Assert.Equal(HttpStatusCode.OK, change.StatusCode);
        var newToken = (await change.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("accessToken").GetString();

        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(client, oldToken));
        Assert.Equal(HttpStatusCode.OK, await MeAsync(client, newToken));
    }

    private static async Task<HttpStatusCode> MeAsync(HttpClient client, string? token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var response = await client.SendAsync(request);
        return response.StatusCode;
    }

    [Fact]
    public async Task AdminCanResetByEmail_AndIsToldThePasswordChanged()
    {
        using var kit = new Kit();
        var db = kit.Db;
        var admin = await kit.AddUserAsync(u =>
        {
            u.Email = "boss@jadded.eg";
            u.Role = UserRoles.Admin;
        });
        db.DevicePushTokens.Add(new DevicePushToken { Id = Guid.NewGuid(), UserId = admin.Id, Token = "ExponentPushToken[admin]" });
        await db.SaveChangesAsync();

        await kit.ForgotAsync(admin.Email);
        var result = await kit.ResetAsync(kit.Emails.LastCode, "NewAdmin456!", admin.Email);

        Assert.True(result.Succeeded);
        Assert.True(kit.Hasher.VerifyPassword("NewAdmin456!", admin.PasswordHash));
        Assert.Empty(db.DevicePushTokens);
        Assert.Equal(admin.Email, Assert.Single(kit.Emails.Messages).To);
    }

    private sealed class Kit : IDisposable
    {
        public Kit()
        {
            Db = new ApplicationDBContext(new DbContextOptionsBuilder<ApplicationDBContext>()
                .UseInMemoryDatabase($"password-{Guid.NewGuid():N}")
                .Options);
            Tokens = new JwtTokenService(Options.Create(new AuthOptions()), Clock);
            Otp = new EmailOtpService(Db, Emails, new NullRequestHeaderAccessor(), Clock);
            Background = new ServiceCollection()
                .AddSingleton<IApplicationDBContext>(Db)
                .AddSingleton(Otp)
                .BuildServiceProvider();
        }

        public FakeTimeProvider Clock { get; } = new(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        public ApplicationDBContext Db { get; }
        public PasswordHasherService Hasher { get; } = new();
        public JwtTokenService Tokens { get; }
        public RecordingEmailSender Emails { get; } = new();
        public RecordingTokenState TokenState { get; } = new();
        public EmailOtpService Otp { get; }
        public IAuthThrottle Throttle { get; set; } = new NoThrottle();
        private ServiceProvider Background { get; }

        private PasswordChangedNotifier Notifier =>
            new(Db, Emails, NullLogger<PasswordChangedNotifier>.Instance);

        public async Task<User> AddUserAsync(Action<User>? configure = null)
        {
            var now = Clock.GetUtcNow().UtcDateTime;
            var user = new User
            {
                Id = Guid.NewGuid(),
                FullName = "Password User",
                Email = Email,
                PasswordHash = Hasher.HashPassword(OldPassword),
                Role = UserRoles.User,
                IsActive = true,
                IsEmailVerified = true,
                CreatedAt = now,
                UpdatedAt = now,
            };
            configure?.Invoke(user);
            Db.Users.Add(user);
            await Db.SaveChangesAsync();
            return user;
        }

        public Task<Jadded.Application.Common.Bases.Response<ForgotPasswordResponse>> ForgotAsync(string email) =>
            new ForgotPasswordHandler(
                    Db,
                    Throttle,
                    new InlineDispatcher(Background),
                    new NullRequestHeaderAccessor(),
                    new TestUser(Guid.Empty, "203.0.113.7"),
                    Options.Create(new AuthOptions { ForgotPasswordFloorSeconds = 0 }),
                    Clock,
                    NullLogger<ForgotPasswordHandler>.Instance)
                .Handle(new ForgotPasswordRequest(email), CancellationToken.None);

        public Task<Jadded.Application.Common.Bases.Response<ResetPasswordResponse>> ResetAsync(
            string code, string newPassword, string email = Email) =>
            new ResetPasswordHandler(Db, Hasher, TokenState, Notifier, Throttle, new NoLock(), SecurityHandlers.PostCommit(), Clock)
                .Handle(new ResetPasswordRequest(email, code, newPassword), CancellationToken.None);

        public Task<Jadded.Application.Common.Bases.Response<AuthResponse>> ChangeAsync(Guid userId, string current, string next) =>
            new ChangePasswordHandler(Db, new SignedInUser(userId), Hasher, Tokens, TokenState, Notifier, Throttle, new NoLock(), SecurityHandlers.PostCommit(), Clock)
                .Handle(new ChangePasswordRequest(current, next), CancellationToken.None);

        public Task<Jadded.Application.Common.Bases.Response<AuthResponse>> LoginAsync(string password) =>
            SecurityHandlers.Login(Db, Hasher, Tokens, Clock).Handle(new LoginRequest(Email, password), CancellationToken.None);

        public void Dispose() => Db.Dispose();
    }

    private sealed class SignedInUser(Guid id) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => PasswordFlowTests.Email;
        public Guid? SessionId => null;
    }

    private sealed class RecordingEmailSender : IEmailSender
    {
        public List<(EmailCodePurpose Purpose, string Code)> Codes { get; } = [];
        public List<EmailMessage> Messages { get; } = [];
        public bool Fail { get; set; }
        public string LastCode => Codes[^1].Code;

        public Task SendAsync(EmailMessage message, CancellationToken ct = default)
        {
            ThrowIfFailing();
            Messages.Add(message);
            return Task.CompletedTask;
        }

        public Task SendCodeAsync(string toEmail, EmailCodePurpose purpose, string code, string? language = null, CancellationToken ct = default)
        {
            ThrowIfFailing();
            Codes.Add((purpose, code));
            return Task.CompletedTask;
        }

        private void ThrowIfFailing()
        {
            if (Fail)
            {
                throw new InvalidOperationException("Mail is down.");
            }
        }
    }

    private sealed class RecordingTokenState : IAccessTokenStateCheck
    {
        public List<Guid> Invalidated { get; } = [];
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(AccessTokenState.Active);
        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) => Task.FromResult(true);
        public void InvalidateUser(Guid userId) => Invalidated.Add(userId);
    }
}
