namespace RadiBoilerplate.Application.Common;

public interface ICurrentUser
{
    Guid Id { get; }
    Guid? UserId => IsAuthenticated ? Id : null;
    bool IsAuthenticated => Id != Guid.Empty;
    string Email { get; }
    Guid? SessionId { get; }
    string? IpAddress => null;
}
