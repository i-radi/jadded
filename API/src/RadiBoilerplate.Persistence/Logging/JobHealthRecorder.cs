using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Logging;

namespace RadiBoilerplate.Persistence.Logging;

internal sealed partial class JobHealthRecorder(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    ILogger<JobHealthRecorder> logger) : IHealthRecorder
{
    public async Task RecordAsync(string source, bool ok, string? detail, CancellationToken ct = default)
    {
        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<IApplicationDBContext>();
            db.JobHealthLogs.Add(new JobHealthRecord
            {
                Id = Guid.NewGuid(),
                Source = source,
                IsHealthy = ok,
                Detail = detail,
                RecordedAt = timeProvider.GetUtcNow().UtcDateTime,
            });
            await db.SaveChangesAsync(ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogFailed(logger, ex, source);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Failed to record job health for {Source}")]
    private static partial void LogFailed(ILogger logger, Exception ex, string source);
}
