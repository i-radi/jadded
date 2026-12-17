using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Domain.Logging;

/// <summary>
/// Persistent backend error log record storing unexpected exceptions, stack traces, and request context.
/// </summary>
public sealed class ErrorLogRecord : BaseSoftDeleteAuditableEntity, IEphemeralEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Message { get; set; } = string.Empty;
    public string? StackTrace { get; set; }
    public string? ExceptionType { get; set; }
    public string? Source { get; set; }
    public string? Path { get; set; }
    public string? Method { get; set; }
    public string? QueryString { get; set; }
    public int? StatusCode { get; set; }
    public Guid? UserId { get; set; }
    public string? TraceId { get; set; }
}
