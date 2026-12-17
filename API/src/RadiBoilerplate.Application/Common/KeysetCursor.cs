using System.Buffers.Text;
using System.Globalization;
using System.Text;
using FluentValidation;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Application.Common;

/// <summary>Opt-in keyset pagination parameters shared across list requests.</summary>
public interface IKeysetPagedRequest
{
    int? Limit { get; }
    string? Cursor { get; }
}

/// <summary>
/// Opaque keyset cursor helpers (<see cref="NextCursorHeader"/>) and shared paging limits.
/// </summary>
public static class KeysetCursor
{
    public const string NextCursorHeader = "X-Next-Cursor";
    public const int MaxLimit = 200;

    public static string Encode(DateTime at, Guid id)
    {
        var utc = at.Kind switch
        {
            DateTimeKind.Utc => at,
            DateTimeKind.Local => at.ToUniversalTime(),
            _ => DateTime.SpecifyKind(at, DateTimeKind.Utc),
        };
        return Base64Url.EncodeToString(Encoding.UTF8.GetBytes($"{utc:O}|{id:D}"));
    }

    public static bool TryDecode(string? cursor, out DateTime at, out Guid id)
    {
        at = default;
        id = default;
        if (string.IsNullOrEmpty(cursor))
        {
            return false;
        }

        try
        {
            var parts = Encoding.UTF8.GetString(Base64Url.DecodeFromChars(cursor)).Split('|');
            if (parts.Length != 2)
            {
                return false;
            }

            if (!DateTime.TryParseExact(parts[0], "O", CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var parsed)
                || parsed.Kind != DateTimeKind.Utc)
            {
                return false;
            }

            if (!Guid.TryParseExact(parts[1], "D", out id))
            {
                return false;
            }

            at = parsed;
            return true;
        }
        catch (FormatException)
        {
            return false;
        }
    }

    public static string Encode(DateOnly date, Guid id) =>
        Base64Url.EncodeToString(Encoding.UTF8.GetBytes($"{date:yyyy-MM-dd}|{id:D}"));

    public static bool TryDecode(string? cursor, out DateOnly date, out Guid id)
    {
        date = default;
        id = default;
        if (string.IsNullOrEmpty(cursor))
        {
            return false;
        }

        try
        {
            var parts = Encoding.UTF8.GetString(Base64Url.DecodeFromChars(cursor)).Split('|');
            return parts.Length == 2
                && DateOnly.TryParseExact(parts[0], "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out date)
                && Guid.TryParseExact(parts[1], "D", out id);
        }
        catch (FormatException)
        {
            return false;
        }
    }

    public static void ApplyNextCursor<T>(List<T> items, int limit, IRequestHeaderAccessor headers, Func<T, string> encodeCursor)
    {
        ArgumentNullException.ThrowIfNull(items);
        ArgumentNullException.ThrowIfNull(headers);
        ArgumentNullException.ThrowIfNull(encodeCursor);

        if (items.Count <= limit)
        {
            return;
        }

        items.RemoveRange(limit, items.Count - limit);
        headers.SetResponseHeader(NextCursorHeader, encodeCursor(items[^1]));
    }
}

public static class KeysetPagingValidatorExtensions
{
    public static void AddDateTimePagingRules<T>(this AbstractValidator<T> validator) where T : IKeysetPagedRequest =>
        AddPagingRules(validator, c => KeysetCursor.TryDecode(c, out DateTime _, out _));

    public static void AddDateOnlyPagingRules<T>(this AbstractValidator<T> validator) where T : IKeysetPagedRequest =>
        AddPagingRules(validator, c => KeysetCursor.TryDecode(c, out DateOnly _, out _));

    private static void AddPagingRules<T>(AbstractValidator<T> validator, Func<string, bool> tryDecode)
        where T : IKeysetPagedRequest
    {
        validator.RuleFor(x => x.Limit)
            .InclusiveBetween(1, KeysetCursor.MaxLimit)
            .When(x => x.Limit.HasValue)
            .WithMessage($"Limit must be between 1 and {KeysetCursor.MaxLimit}")
            .WithErrorCode(ApiErrorCodes.InvalidLimit);

        validator.RuleFor(x => x.Cursor)
            .Must(c => tryDecode(c!))
            .When(x => x.Cursor is not null)
            .WithMessage("Cursor is not valid")
            .WithErrorCode(ApiErrorCodes.InvalidCursor);

        validator.RuleFor(x => x.Limit)
            .NotNull()
            .When(x => x.Cursor is not null)
            .WithMessage("Limit is required with a cursor")
            .WithErrorCode(ApiErrorCodes.LimitRequired);
    }
}
