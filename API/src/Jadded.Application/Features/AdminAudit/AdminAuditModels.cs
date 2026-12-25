using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminAudit;

/// <summary>
/// One audit row. <see cref="ActorName"/> and <see cref="ActorEmail"/> are null for a deleted account and
/// for the system actor (the zero id).
/// </summary>
public sealed record AdminAuditEntryDto(
    Guid Id,
    DateTime CreatedAt,
    Guid ActorId,
    string? ActorName,
    string? ActorEmail,
    string Action,
    string EntityType,
    string EntityId,
    string? Details,
    string? OldValue,
    string? NewValue,
    string? Reason);

/// <summary>The audit filters, shared by the list and the export.</summary>
public sealed record AuditFilter(
    string? Actor,
    string? Action,
    string? EntityType,
    string? EntityId,
    string? From,
    string? To,
    string? SortDir);

internal static class AdminAuditMapper
{
    public const string SystemActor = "system";
    public const string DateFormat = "yyyy-MM-dd";

    public static bool IsDate(string? value) =>
        string.IsNullOrWhiteSpace(value) || DateOnly.TryParseExact(value, DateFormat, out _);

    public static IQueryable<AuditLogRecord> Filter(IApplicationDBContext db, AuditFilter filter)
    {
        var query = db.AuditLogs.AsNoTracking();

        var actor = filter.Actor?.Trim();
        if (!string.IsNullOrEmpty(actor))
        {
            if (string.Equals(actor, SystemActor, StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(a => a.ActorId == Guid.Empty);
            }
            else if (Guid.TryParse(actor, out var actorId))
            {
                query = query.Where(a => a.ActorId == actorId);
            }
            else
            {
#pragma warning disable CA1304, CA1311, CA1862
                var term = actor.ToLowerInvariant();
                query = query.Where(a => db.Users.Any(u => u.Id == a.ActorId
                    && (u.Email.ToLower().Contains(term) || u.FullName.ToLower().Contains(term))));
#pragma warning restore CA1304, CA1311, CA1862
            }
        }

        var actions = filter.Action?.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
        if (actions is { Count: > 0 })
        {
            query = query.Where(a => actions.Contains(a.Action));
        }

        var type = filter.EntityType?.Trim();
        var id = filter.EntityId?.Trim();
        if (!string.IsNullOrEmpty(type) && !string.IsNullOrEmpty(id))
        {
            var target = $"{type}:{id}";
            query = query.Where(a => a.Target == target);
        }
        else if (!string.IsNullOrEmpty(type))
        {
            var prefix = type + ":";
            query = query.Where(a => a.Target != null && a.Target.StartsWith(prefix));
        }
        else if (!string.IsNullOrEmpty(id))
        {
            var suffix = ":" + id;
            query = query.Where(a => a.Target != null && a.Target.EndsWith(suffix));
        }

        // Cairo calendar days, both ends included.
        if (DateOnly.TryParseExact(filter.From, DateFormat, out var from))
        {
            var start = CairoCalendar.StartOfDayUtc(from);
            query = query.Where(a => a.CreatedAt >= start);
        }

        if (DateOnly.TryParseExact(filter.To, DateFormat, out var to) && to < DateOnly.MaxValue)
        {
            var end = CairoCalendar.StartOfDayUtc(to.AddDays(1));
            query = query.Where(a => a.CreatedAt < end);
        }

        return string.Equals(filter.SortDir, "asc", StringComparison.OrdinalIgnoreCase)
            ? query.OrderBy(a => a.CreatedAt).ThenBy(a => a.Id)
            : query.OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.Id);
    }

    public static async Task<List<AdminAuditEntryDto>> ToDtosAsync(
        IApplicationDBContext db,
        IReadOnlyList<AuditLogRecord> rows,
        CancellationToken cancellationToken)
    {
        var ids = rows.Select(r => r.ActorId).Distinct().ToList();

        // Deleted accounts are not found here, which leaves their name and email null.
        var actors = await db.Users
            .AsNoTracking()
            .Where(u => ids.Contains(u.Id) && !u.IsDeleted)
            .Select(u => new { u.Id, u.FullName, u.Email })
            .ToDictionaryAsync(u => u.Id, cancellationToken);

        return rows.Select(row =>
        {
            actors.TryGetValue(row.ActorId, out var actor);
            var target = row.Target ?? string.Empty;
            var split = target.IndexOf(':', StringComparison.Ordinal);
            return new AdminAuditEntryDto(
                row.Id,
                row.CreatedAt,
                row.ActorId,
                actor?.FullName,
                actor?.Email,
                row.Action,
                split < 0 ? target : target[..split],
                split < 0 ? string.Empty : target[(split + 1)..],
                row.Details,
                row.OldValue,
                row.NewValue,
                row.Reason);
        }).ToList();
    }
}
