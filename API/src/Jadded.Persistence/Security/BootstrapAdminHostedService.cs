using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Users;

namespace Jadded.Persistence.Security;

public sealed partial class BootstrapAdminSeeder(
    IApplicationDBContext db,
    IPasswordHasherService passwordHasher,
    TimeProvider timeProvider,
    IOptions<BootstrapAdminOptions> options,
    ILogger<BootstrapAdminSeeder> logger)
{
    public async Task EnsureAdminAsync(CancellationToken cancellationToken)
    {
        var settings = options.Value;
        if (string.IsNullOrWhiteSpace(settings.Email) || string.IsNullOrWhiteSpace(settings.Password))
        {
            LogSkipped();
            return;
        }

        var normalizedEmail = settings.Email.Trim().ToLowerInvariant();
        var now = timeProvider.GetUtcNow().UtcDateTime;

#pragma warning disable CA1304, CA1311, CA1862
        var existing = await db.Users
            .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (existing is null)
        {
            var fullName = string.IsNullOrWhiteSpace(settings.FullName)
                ? "Jadded Admin"
                : settings.FullName.Trim();

            db.Users.Add(new User
            {
                Id = Guid.NewGuid(),
                FullName = fullName,
                Email = normalizedEmail,
                PasswordHash = passwordHasher.HashPassword(settings.Password),
                Role = UserRoles.Admin,
                IsActive = true,
                IsEmailVerified = true,
                CreatedAt = now,
                UpdatedAt = now,
            });

            await db.SaveChangesAsync(cancellationToken);
            LogAdminCreated(normalizedEmail);
            return;
        }

        if (existing.Role != UserRoles.Admin || !existing.IsActive || !existing.IsEmailVerified)
        {
            existing.Role = UserRoles.Admin;
            existing.IsActive = true;
            existing.IsEmailVerified = true;
            existing.UpdatedAt = now;
            await db.SaveChangesAsync(cancellationToken);
            LogAdminPromoted(normalizedEmail);
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "BootstrapAdmin skipped because Email or Password is not configured.")]
    private partial void LogSkipped();

    [LoggerMessage(Level = LogLevel.Information, Message = "BootstrapAdmin created initial Admin account '{Email}'.")]
    private partial void LogAdminCreated(string email);

    [LoggerMessage(Level = LogLevel.Information, Message = "BootstrapAdmin ensured Admin role and active status for '{Email}'.")]
    private partial void LogAdminPromoted(string email);
}

public sealed class BootstrapAdminHostedService(IServiceScopeFactory scopeFactory) : IHostedService
{
    public async Task StartAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var seeder = scope.ServiceProvider.GetRequiredService<BootstrapAdminSeeder>();
        await seeder.EnsureAdminAsync(cancellationToken);
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
