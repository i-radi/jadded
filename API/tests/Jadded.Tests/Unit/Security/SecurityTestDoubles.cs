using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Application.Integrations;
using Jadded.Persistence.Context;
using Microsoft.Extensions.Logging.Abstractions;

namespace Jadded.Tests.Unit.Security;

internal sealed class NoThrottle : IAuthThrottle
{
    public Task<TimeSpan?> ReserveAsync(string scope, string subject, string? clientIp, CancellationToken cancellationToken = default) =>
        Task.FromResult<TimeSpan?>(null);

    public Task ResetAsync(string scope, string subject, string? clientIp, CancellationToken cancellationToken = default) =>
        Task.CompletedTask;
}

internal sealed class NoLock : IPessimisticLockService
{
    public List<string> Keys { get; } = [];

    public Task AcquireAdvisoryLockAsync(string lockKey, CancellationToken cancellationToken = default)
    {
        Keys.Add(lockKey);
        return Task.CompletedTask;
    }
}

/// <summary>Runs "background" work immediately, so tests see its result as soon as the request returns.</summary>
internal sealed class InlineDispatcher(IServiceProvider services) : IBackgroundWorkDispatcher
{
    public void Enqueue(Func<IServiceProvider, CancellationToken, Task> work)
    {
        using var scope = services.CreateScope();
        work(scope.ServiceProvider, CancellationToken.None).GetAwaiter().GetResult();
    }

    public void EnqueueDurable<TService>(System.Linq.Expressions.Expression<Func<TService, Task>> jobExpression)
        where TService : notnull =>
        Enqueue((provider, _) => jobExpression.Compile()(provider.GetRequiredService<TService>()));
}

internal sealed class TestUser(Guid id, string? ipAddress = null, string role = "User") : ICurrentUser
{
    public Guid Id => id;
    public string Email => "test@jadded.eg";
    public string Role => role;
    public Guid? SessionId => null;
    public string? IpAddress => ipAddress;
}

internal sealed class AcceptingPasswordHasher : IPasswordHasherService
{
    public string HashPassword(string password) => password;
    public bool VerifyPassword(string password, string passwordHash) => true;
}

internal sealed class FakeIdentityVerifier : IExternalIdentityVerifier
{
    public ExternalIdentityClaims? Claims { get; set; }

    public Task<ExternalIdentityClaims?> VerifyGoogleIdTokenAsync(string idToken, CancellationToken ct = default) =>
        Task.FromResult(Claims?.Provider == "google" ? Claims : null);

    public Task<ExternalIdentityClaims?> VerifyAppleIdTokenAsync(string idToken, CancellationToken ct = default) =>
        Task.FromResult(Claims?.Provider == "apple" ? Claims : null);
}

internal static class SecurityHandlers
{
    public static PostCommitActions PostCommit() => new(NullLogger<PostCommitActions>.Instance);

    public static RefreshTokenHandler Refresh(
        ApplicationDBContext db,
        ITokenService tokens,
        TimeProvider clock,
        IAccessTokenStateCheck? tokenState = null) =>
        new(db, tokens, new NoLock(), PostCommit(), tokenState ?? new IgnoringTokenState(), clock);

    public static LoginHandler Login(
        ApplicationDBContext db,
        IPasswordHasherService hasher,
        ITokenService tokens,
        TimeProvider clock,
        IAuthThrottle? throttle = null) =>
        new(db, hasher, tokens, throttle ?? new NoThrottle(), new TestUser(Guid.Empty), clock);

    /// <summary>A delete handler whose password check always passes.</summary>
    public static DeleteMyAccountHandler DeleteAccount(
        ApplicationDBContext db,
        Guid userId,
        TimeProvider clock,
        IPasswordHasherService? hasher = null,
        IExternalIdentityVerifier? verifier = null,
        IAuthThrottle? throttle = null,
        IAccessTokenStateCheck? tokenState = null,
        IAppleTokenRevoker? apple = null) =>
        new(
            db,
            new TestUser(userId),
            hasher ?? new AcceptingPasswordHasher(),
            verifier ?? new FakeIdentityVerifier(),
            throttle ?? new NoThrottle(),
            new NoLock(),
            PostCommit(),
            tokenState ?? new IgnoringTokenState(),
            apple ?? new RecordingAppleRevoker(),
            new AccountDeletionService(db),
            clock);

    private sealed class IgnoringTokenState : IAccessTokenStateCheck
    {
        public Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) =>
            Task.FromResult(AccessTokenState.Active);

        public Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default) =>
            Task.FromResult(true);

        public void InvalidateUser(Guid userId)
        {
        }
    }
}

internal sealed class RecordingAppleRevoker : IAppleTokenRevoker
{
    public List<(string Code, string? ClientId)> Calls { get; } = [];

    public Task RevokeAsync(string authorizationCode, string? clientId, CancellationToken ct = default)
    {
        Calls.Add((authorizationCode, clientId));
        return Task.CompletedTask;
    }
}
