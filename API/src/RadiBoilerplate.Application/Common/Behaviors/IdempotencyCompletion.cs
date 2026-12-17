using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace RadiBoilerplate.Application.Common.Behaviors;

public sealed class IdempotencyCompletion
{
    private Reservation? _current;

    internal void Begin(object request, Guid reservationId, TimeSpan ttl) =>
        _current = new Reservation(request, reservationId, ttl);

    internal Reservation? For(object request) =>
        _current is { } r && ReferenceEquals(r.Request, request) ? r : null;

    internal void End(object request)
    {
        if (_current is { } r && ReferenceEquals(r.Request, request))
        {
            _current = null;
        }
    }

    internal sealed class Reservation(object request, Guid reservationId, TimeSpan ttl)
    {
        public object Request { get; } = request;
        public Guid ReservationId { get; } = reservationId;
        public TimeSpan Ttl { get; } = ttl;
        public bool CompletedInTransaction { get; set; }
    }
}

internal static class IdempotencyResponses
{
    public static readonly JsonSerializerOptions JsonOptions = CreateJsonOptions();

    public static bool IsFailure(object? response) =>
        response?.GetType().GetProperty("Succeeded") is { } succeeded
        && succeeded.PropertyType == typeof(bool)
        && succeeded.GetValue(response) is false;

    public static bool ShouldCache(object? response, out int statusCode)
    {
        statusCode = (int)HttpStatusCode.OK;
        if (response is null || IsFailure(response))
        {
            return false;
        }

        var type = response.GetType();
        var statusProp = type.GetProperty("StatusCode");
        if (statusProp?.GetValue(response) is HttpStatusCode httpStatus)
        {
            statusCode = (int)httpStatus;
            return statusCode is >= 200 and < 300;
        }

        return true;
    }

    private static JsonSerializerOptions CreateJsonOptions()
    {
        var opts = new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            ReferenceHandler = ReferenceHandler.IgnoreCycles
        };
        opts.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseUpper));
        return opts;
    }
}
