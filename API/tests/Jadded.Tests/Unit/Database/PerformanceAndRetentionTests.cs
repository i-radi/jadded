using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using Npgsql;
using Jadded.Application.Common.Interfaces;
using Jadded.BackgroundJobs;
using Jadded.Domain.Logging;
using Jadded.Domain.Settings;
using Jadded.Domain.Users;
using Jadded.Persistence;
using Jadded.Persistence.Context;
using Jadded.Persistence.Security;
using Jadded.Persistence.Settings;

namespace Jadded.Tests.Unit.Database;

public sealed class PerformanceAndRetentionTests
{
    [Fact]
    public void DatabaseConnection_Normalize_AppliesBoundedPoolAndTimeoutDefaults()
    {
        var normalized = DatabaseConnection.Normalize("postgresql://localhost/jadded_test");
        var builder = new NpgsqlConnectionStringBuilder(normalized);

        Assert.Equal("localhost", builder.Host);
        Assert.Equal("jadded_test", builder.Database);
        Assert.Equal(20, builder.MaxPoolSize);
        Assert.Equal(30, builder.Timeout);
        Assert.Equal(30, builder.CommandTimeout);
        Assert.Equal(30, builder.KeepAlive);
        Assert.Equal(60, builder.ConnectionIdleLifetime);
        Assert.Equal(10, builder.ConnectionPruningInterval);
        Assert.Equal(SslMode.Require, builder.SslMode);
    }

    [Fact]
    public void JobsOptions_DefaultsErrorLogRetentionToSevenDays()
    {
        var options = new JobsOptions();
        Assert.Equal(7, options.ErrorLogRetentionDays);
    }

    [Fact]
    public async Task CachedAccessTokenStateCheck_And_AppSettingsStore_WorkWithBoundedMemoryCacheSizeLimit()
    {
        var dbName = $"bounded-cache-{Guid.NewGuid():N}";
        var now = new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero);
        var clock = new FakeTimeProvider(now);

        var services = new ServiceCollection();
        services.AddDbContext<ApplicationDBContext>(opts => opts.UseInMemoryDatabase(dbName));
        services.AddScoped<IApplicationDBContext>(sp => sp.GetRequiredService<ApplicationDBContext>());
        await using var provider = services.BuildServiceProvider();

        var activeUserId = Guid.NewGuid();
        var activeSessionId = Guid.NewGuid();
        var bannedUserId = Guid.NewGuid();
        var bannedSessionId = Guid.NewGuid();
        var revokedSessionId = Guid.NewGuid();

        await using (var seedScope = provider.CreateAsyncScope())
        {
            var db = seedScope.ServiceProvider.GetRequiredService<ApplicationDBContext>();
            db.Users.AddRange(
                new User
                {
                    Id = activeUserId,
                    FullName = "Active User",
                    Email = "active@jadded.eg",
                    PasswordHash = "hash",
                    IsActive = true,
                    IsBanned = false,
                },
                new User
                {
                    Id = bannedUserId,
                    FullName = "Banned User",
                    Email = "banned@jadded.eg",
                    PasswordHash = "hash",
                    IsActive = true,
                    IsBanned = true,
                });

            db.RefreshTokens.AddRange(
                new RefreshToken
                {
                    Id = activeSessionId,
                    UserId = activeUserId,
                    TokenHash = "hash-active",
                    ExpiresAt = now.UtcDateTime.AddDays(7),
                    RevokedAt = null,
                },
                new RefreshToken
                {
                    Id = revokedSessionId,
                    UserId = activeUserId,
                    TokenHash = "hash-revoked",
                    ExpiresAt = now.UtcDateTime.AddDays(7),
                    RevokedAt = now.UtcDateTime.AddMinutes(-5),
                },
                new RefreshToken
                {
                    Id = bannedSessionId,
                    UserId = bannedUserId,
                    TokenHash = "hash-banned",
                    ExpiresAt = now.UtcDateTime.AddDays(7),
                    RevokedAt = null,
                });

            db.AppSettings.Add(new AppSettingRecord
            {
                Key = "site.name",
                ValueJson = "\"Jadded\"",
                UpdatedAt = now.UtcDateTime,
            });

            await db.SaveChangesAsync();
        }

        using var boundedCache = new MemoryCache(new MemoryCacheOptions { SizeLimit = 100 });
        var scopeFactory = provider.GetRequiredService<IServiceScopeFactory>();

        var tokenCheck = new CachedAccessTokenStateCheck(scopeFactory, boundedCache, clock);
        Assert.True(await tokenCheck.IsActiveAsync(activeUserId, activeSessionId));
        Assert.False(await tokenCheck.IsActiveAsync(activeUserId, revokedSessionId));
        Assert.False(await tokenCheck.IsActiveAsync(bannedUserId, bannedSessionId));

        var settingsStore = new AppSettingsStore(scopeFactory, boundedCache, clock);
        var raw = await settingsStore.GetRawAsync("site.name");
        Assert.Equal("\"Jadded\"", raw);
        Assert.Equal(4, boundedCache.Count);
    }

    [Fact]
    public async Task ErrorLogPurger_DeletesOnlyLogsOlderThanSevenDays()
    {
        var dbName = $"error-log-purge-{Guid.NewGuid():N}";
        var now = new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero);
        var clock = new FakeTimeProvider(now);

        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        await using var db = new ApplicationDBContext(options);
        var persistence = new EfPersistenceOperations(db);

        var oldEightDays = new ErrorLogRecord
        {
            Id = Guid.NewGuid(),
            Message = "8 days old",
            CreatedAt = now.UtcDateTime.AddDays(-8),
            UpdatedAt = now.UtcDateTime.AddDays(-8),
        };
        var oldJustPastSevenDays = new ErrorLogRecord
        {
            Id = Guid.NewGuid(),
            Message = "7 days and 1 minute old",
            CreatedAt = now.UtcDateTime.AddDays(-7).AddMinutes(-1),
            UpdatedAt = now.UtcDateTime.AddDays(-7).AddMinutes(-1),
        };
        var recentSixDays = new ErrorLogRecord
        {
            Id = Guid.NewGuid(),
            Message = "6 days old",
            CreatedAt = now.UtcDateTime.AddDays(-6),
            UpdatedAt = now.UtcDateTime.AddDays(-6),
        };
        var recentToday = new ErrorLogRecord
        {
            Id = Guid.NewGuid(),
            Message = "today",
            CreatedAt = now.UtcDateTime,
            UpdatedAt = now.UtcDateTime,
        };

        db.ErrorLogs.AddRange(oldEightDays, oldJustPastSevenDays, recentSixDays, recentToday);
        await db.SaveChangesAsync();

        var deletedCount = await ErrorLogPurger.PurgeOlderThanAsync(db, persistence, clock, retentionDays: 7);
        Assert.Equal(2, deletedCount);

        var remainingIds = await db.ErrorLogs
            .IgnoreQueryFilters()
            .Select(x => x.Id)
            .ToListAsync();

        Assert.Equal(2, remainingIds.Count);
        Assert.Contains(recentSixDays.Id, remainingIds);
        Assert.Contains(recentToday.Id, remainingIds);
    }
}
