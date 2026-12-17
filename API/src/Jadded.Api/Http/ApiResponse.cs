using System.Text.Json.Serialization;

namespace Jadded.Api.Http;

public sealed record ApiResponse<T>(T Data, string RequestId = "")
{
    public bool Success => true;
}

public sealed record ApiErrorResponse(ApiError Error, string RequestId = "")
{
    public bool Success => false;

    public static ApiErrorResponse Create(
        string code,
        string message,
        object? details = null,
        IReadOnlyDictionary<string, string>? fieldCodes = null,
        string? requestId = null) =>
        new(new ApiError(code, message, details, fieldCodes), requestId ?? string.Empty);
}

public sealed record ApiError(
    string Code,
    string Message,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] object? Details = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyDictionary<string, string>? FieldCodes = null);

public static class ApiResponse
{
    public static ApiResponse<T> Ok<T>(T data, string? requestId = null) => new(data, requestId ?? string.Empty);
}
