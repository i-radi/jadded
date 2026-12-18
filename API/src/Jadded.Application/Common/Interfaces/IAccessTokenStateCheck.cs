namespace Jadded.Application.Common.Interfaces;

public enum AccessTokenState
{
    Active,
    Banned,
    Inactive,
    SessionRevoked,
}

public interface IAccessTokenStateCheck
{
    Task<AccessTokenState> CheckAsync(Guid userId, Guid? sessionId, CancellationToken ct = default);
    Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default);
    void InvalidateUser(Guid userId);
}
