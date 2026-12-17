namespace RadiBoilerplate.Application.Common.Interfaces;

public interface IAppSettingsStore
{
    Task<string?> GetRawAsync(string key, CancellationToken ct = default);
    Task<T?> GetAsync<T>(string key, CancellationToken ct = default);
    Task SetAsync<T>(string key, T value, CancellationToken ct = default);
}
