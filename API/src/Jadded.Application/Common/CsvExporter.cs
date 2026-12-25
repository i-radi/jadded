using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Common;

public sealed record CsvFile(byte[] Content, string FileName);

/// <summary>Turns an admin table's current filter into a file: capped, never truncated, and audited.</summary>
public sealed class CsvExporter(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IRequestHeaderAccessor headers,
    TimeProvider timeProvider)
    : ResponseHandler
{
    public const int MaxRows = 10_000;
    public const string AuditAction = "CSV_EXPORTED";

    /// <param name="table">Names the file and the audit target.</param>
    /// <param name="rows">The list's own query, already filtered and sorted, without paging.</param>
    /// <param name="filters">What was asked for, written to the audit log.</param>
    public async Task<Response<CsvFile>> ExportAsync<T>(
        string table,
        IQueryable<T> rows,
        IReadOnlyList<CsvColumn<T>> columns,
        object filters,
        CancellationToken cancellationToken)
    {
        var total = await rows.CountAsync(cancellationToken);
        if (total > MaxRows)
        {
            return TooLarge(total);
        }

        // One more than the cap, so rows added since the count cannot be cut off silently.
        var items = await rows.Take(MaxRows + 1).ToListAsync(cancellationToken);
        if (items.Count > MaxRows)
        {
            return TooLarge(items.Count);
        }

        var language = UserLanguageLookup.FromAcceptLanguage(headers.GetHeader("Accept-Language"));
        var content = CsvWriter.Write(items, columns, language == UserLanguages.Arabic);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = AuditAction,
            Target = $"export:{table}",
            Details = JsonSerializer.Serialize(new { filters, rows = items.Count }),
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);

        var stamp = CairoCalendar.ToLocal(now).ToString("yyyyMMdd-HHmm", CultureInfo.InvariantCulture);
        return Success(new CsvFile(content, $"jadded-{table}-{stamp}.csv"));
    }

    private Response<CsvFile> TooLarge(int total) =>
        UnprocessableEntity<CsvFile>(
            $"The export has {total} rows; the limit is {MaxRows}. Narrow the filter.",
            ApiErrorCodes.ExportTooLarge,
            new { total, limit = MaxRows });
}
