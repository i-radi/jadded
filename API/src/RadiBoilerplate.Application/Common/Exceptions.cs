using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Application.Common;

public abstract class AppException(string message) : Exception(message);

public sealed class ValidationException : AppException
{
    public IReadOnlyDictionary<string, string> Details { get; }
    public IReadOnlyDictionary<string, string>? FieldCodes { get; }

    public ValidationException(
        IReadOnlyDictionary<string, string> details,
        IReadOnlyDictionary<string, string>? fieldCodes = null)
        : base("Request validation failed")
    {
        Details = details;
        FieldCodes = fieldCodes is { Count: > 0 } ? fieldCodes : null;
    }

    public ValidationException(string field, string problem, string? code = null)
        : this(
            new Dictionary<string, string> { [field] = problem },
            string.IsNullOrWhiteSpace(code) ? null : new Dictionary<string, string> { [field] = code })
    {
    }
}

public sealed class UnauthorizedException(string message = "Authentication required") : AppException(message);

public sealed class NotFoundException : AppException
{
    public string Code { get; }

    public NotFoundException()
        : this("Resource", ApiErrorCodes.NotFound)
    {
    }

    public NotFoundException(string resource)
        : this(resource, ApiErrorCodes.NotFound)
    {
    }

    public NotFoundException(string resource, string code)
        : base($"{resource} not found")
    {
        Code = string.IsNullOrWhiteSpace(code) ? ApiErrorCodes.NotFound : code;
    }
}

public sealed class ForbiddenException(string message = "Access denied") : AppException(message);

public sealed class ConflictException(string message = "Resource already exists") : AppException(message);

public enum FailureKind
{
    BadRequest,
    Forbidden,
    Unprocessable,
    TooManyRequests,
    Conflict,
}

public sealed class BusinessRuleException : AppException
{
    public string Code { get; }
    public FailureKind Kind { get; }
    public string? Details { get; }

    public BusinessRuleException(string code, string message)
        : this(code, message, FailureKind.Unprocessable, null)
    {
    }

    public BusinessRuleException(string code, string message, string? details)
        : this(code, message, FailureKind.Unprocessable, details)
    {
    }

    public BusinessRuleException(string code, string message, FailureKind kind)
        : this(code, message, kind, null)
    {
    }

    public BusinessRuleException(string code, string message, FailureKind kind, string? details)
        : base(message)
    {
        Code = code;
        Kind = kind;
        Details = details;
    }
}
