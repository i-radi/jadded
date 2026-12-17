using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Tests.Unit.Common;

public sealed class KeysetCursorTests
{
    [Fact]
    public void EncodeAndTryDecode_DateTime_RoundTripsUtc()
    {
        var id = Guid.NewGuid();
        var at = new DateTime(2026, 6, 15, 10, 30, 45, 123, DateTimeKind.Utc);

        var token = KeysetCursor.Encode(at, id);
        var ok = KeysetCursor.TryDecode(token, out DateTime decodedAt, out Guid decodedId);

        Assert.True(ok);
        Assert.Equal(at, decodedAt);
        Assert.Equal(id, decodedId);
    }

    [Fact]
    public void EncodeAndTryDecode_DateOnly_RoundTrips()
    {
        var id = Guid.NewGuid();
        var date = new DateOnly(2026, 6, 15);

        var token = KeysetCursor.Encode(date, id);
        var ok = KeysetCursor.TryDecode(token, out DateOnly decodedDate, out Guid decodedId);

        Assert.True(ok);
        Assert.Equal(date, decodedDate);
        Assert.Equal(id, decodedId);
    }

    [Fact]
    public void ApplyNextCursor_TrimsSentinelAndSetsHeader()
    {
        var headers = new FakeHeaderAccessor();
        var items = new List<(DateTime At, Guid Id)>
        {
            (new DateTime(2026, 1, 3, 0, 0, 0, DateTimeKind.Utc), Guid.NewGuid()),
            (new DateTime(2026, 1, 2, 0, 0, 0, DateTimeKind.Utc), Guid.NewGuid()),
            (new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc), Guid.NewGuid()),
        };

        KeysetCursor.ApplyNextCursor(items, limit: 2, headers, x => KeysetCursor.Encode(x.At, x.Id));

        Assert.Equal(2, items.Count);
        Assert.True(headers.ResponseHeaders.ContainsKey(KeysetCursor.NextCursorHeader));
    }

    private sealed class FakeHeaderAccessor : IRequestHeaderAccessor
    {
        public Dictionary<string, string> ResponseHeaders { get; } = new(StringComparer.OrdinalIgnoreCase);
        public string? GetHeader(string name) => null;
        public void SetResponseHeader(string name, string value) => ResponseHeaders[name] = value;
    }
}
