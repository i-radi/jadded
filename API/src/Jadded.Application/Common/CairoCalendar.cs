namespace Jadded.Application.Common;

/// <summary>Calendar days as people in Egypt see them. Instants are UTC throughout.</summary>
public static class CairoCalendar
{
    public const string TimeZoneId = "Africa/Cairo";

    private static readonly TimeZoneInfo Zone = TimeZoneInfo.FindSystemTimeZoneById(TimeZoneId);

    public static DateTime ToLocal(DateTime utc) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Zone);

    public static DateOnly Date(DateTime utc) => DateOnly.FromDateTime(ToLocal(utc));

    /// <summary>
    /// The first instant of a Cairo day. Egypt moves its clocks at midnight, so on the spring day 00:00
    /// does not exist and the day starts at the first valid time after it.
    /// </summary>
    public static DateTime StartOfDayUtc(DateOnly date)
    {
        var local = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        while (Zone.IsInvalidTime(local))
        {
            local = local.AddMinutes(15);
        }

        // If a midnight happens twice, the earlier one (the larger offset) starts the day.
        var offset = Zone.IsAmbiguousTime(local) ? Zone.GetAmbiguousTimeOffsets(local).Max() : Zone.GetUtcOffset(local);
        return DateTime.SpecifyKind(local - offset, DateTimeKind.Utc);
    }
}
