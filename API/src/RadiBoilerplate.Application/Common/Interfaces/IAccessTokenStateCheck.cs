namespace RadiBoilerplate.Application.Common.Interfaces;

public interface IAccessTokenStateCheck
{
    Task<bool> IsActiveAsync(Guid userId, Guid? sessionId, CancellationToken ct = default);
}
