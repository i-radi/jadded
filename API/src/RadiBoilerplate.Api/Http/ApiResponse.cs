using System.Text.Json.Serialization;

namespace RadiBoilerplate.Api.Http;

public sealed record ApiResponse<T>(T Data)
{
    public bool Success => true;
}

public sealed record ApiErrorResponse(ApiError Error)
{
    public bool Success => false;

    public static ApiErrorResponse Create(
        string code,
        string message,
        object? details = null,
        IReadOnlyDictionary<string, string>? fieldCodes = null) =>
        new(new ApiError(code, message, details, fieldCodes));
}

public sealed record ApiError(
    string Code,
    string Message,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] object? Details = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyDictionary<string, string>? FieldCodes = null);

public static class ApiResponse
{
    public static ApiResponse<T> Ok<T>(T data) => new(data);
}
