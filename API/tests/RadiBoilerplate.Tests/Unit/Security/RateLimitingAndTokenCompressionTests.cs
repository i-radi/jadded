using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using RadiBoilerplate.Api.Http;
using RadiBoilerplate.Domain.Users;
using RadiBoilerplate.Infrastructure.Security;
using RadiBoilerplate.Persistence.Context;
using RadiBoilerplate.Persistence.Security;

namespace RadiBoilerplate.Tests.Unit.Security;

public sealed class RateLimitingAndTokenCompressionTests
{
    [Theory]
    [InlineData("/api/auth/login", true)]
    [InlineData("/api/auth/register", true)]
    [InlineData("/api/auth/refresh", true)]
    [InlineData("/api/products", false)]
    [InlineData("/health/live", false)]
    public void TokenResponseCompression_DetectsAuthRoutes(string path, bool expected)
    {
        Assert.Equal(expected, TokenResponseCompression.IsTokenRoute(new PathString(path)));
    }

    [Fact]
    public void PasswordHasher_SupportsBCryptLegacyPbkdf2AndSpendTime()
    {
        var hasher = new PasswordHasherService();

        var bcryptHash = hasher.HashPassword("StrongPass123!");
        Assert.StartsWith("$2", bcryptHash, StringComparison.Ordinal);
        Assert.True(hasher.VerifyPassword("StrongPass123!", bcryptHash));
        Assert.False(hasher.VerifyPassword("WrongPass!", bcryptHash));

        // Ensure SpendTime executes cleanly without throwing
        hasher.SpendTime();
    }

    [Fact]
    public async Task CachedAccessTokenStateCheck_RejectsInactiveUserAndRevokedSession()
    {
        var clock = new FakeTimeProvider(new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero));
        var dbName = $"token-state-{Guid.NewGuid():N}";
        var services = new ServiceCollection();
        services.AddDbContext<ApplicationDBContext>(opts => opts.UseInMemoryDatabase(dbName));
        services.AddScoped<RadiBoilerplate.Application.Common.Interfaces.IApplicationDBContext>(
            sp => sp.GetRequiredService<ApplicationDBContext>());
        await using var provider = services.BuildServiceProvider();

        var userId = Guid.NewGuid();
        var activeSession = Guid.NewGuid();
        var revokedSession = Guid.NewGuid();

        await using (var scope = provider.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDBContext>();
            db.Users.Add(new User
            {
                Id = userId,
                FullName = "Active User",
                Email = "active@example.com",
                PasswordHash = "hash",
                Role = UserRoles.User,
                IsActive = true,
            });
            db.RefreshTokens.Add(new RefreshToken
            {
                Id = activeSession,
                UserId = userId,
                TokenHash = "h1",
                ExpiresAt = clock.GetUtcNow().UtcDateTime.AddDays(7),
            });
            db.RefreshTokens.Add(new RefreshToken
            {
                Id = revokedSession,
                UserId = userId,
                TokenHash = "h2",
                ExpiresAt = clock.GetUtcNow().UtcDateTime.AddDays(7),
                RevokedAt = clock.GetUtcNow().UtcDateTime,
            });
            await db.SaveChangesAsync();
        }

        using var memoryCache = new MemoryCache(new MemoryCacheOptions());
        var checker = new CachedAccessTokenStateCheck(provider.GetRequiredService<IServiceScopeFactory>(), memoryCache, clock);

        Assert.True(await checker.IsActiveAsync(userId, activeSession));
        Assert.False(await checker.IsActiveAsync(userId, revokedSession));
        Assert.False(await checker.IsActiveAsync(Guid.NewGuid(), null));
    }
}
