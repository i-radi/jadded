namespace Jadded.Application.Common.Interfaces;

public interface IDatabaseTransaction : IAsyncDisposable
{
    Task CommitAsync(CancellationToken cancellationToken = default);
    Task RollbackAsync(CancellationToken cancellationToken = default);
}

public interface IPersistenceOperations
{
    bool HasActiveTransaction { get; }
    bool IsRelational { get; }
    Task<TResult> ExecuteTransactionAsync<TResult>(Func<IDatabaseTransaction?, Task<TResult>> action, CancellationToken cancellationToken = default);
    Task<int> ExecuteDeleteOrRemoveAsync<TEntity>(IQueryable<TEntity> query, CancellationToken cancellationToken = default) where TEntity : class;
    void ClearTrackedChanges();
}

public interface IPessimisticLockService
{
    Task AcquireAdvisoryLockAsync(string lockKey, CancellationToken cancellationToken = default);
}

public interface IPostCommitActions
{
    bool IsActive { get; }
    bool TryBegin();
    void Register(Func<bool, CancellationToken, Task> action);
    Task CompleteAsync(bool committed, CancellationToken ct);
}

public interface IRequestHeaderAccessor
{
    string? GetHeader(string name);
    void SetResponseHeader(string name, string value);
}

public sealed class NullRequestHeaderAccessor : IRequestHeaderAccessor
{
    public string? GetHeader(string name) => null;
    public void SetResponseHeader(string name, string value) { }
}

public interface ISecretProtector
{
    string Protect(string plaintext);
    string Unprotect(string protectedText);
}

public interface IErrorLogService
{
    Task LogErrorAsync(
        Exception exception,
        string? path = null,
        string? method = null,
        string? queryString = null,
        int? statusCode = null,
        Guid? userId = null,
        string? traceId = null,
        CancellationToken cancellationToken = default);

    Task LogAsync(
        string message,
        string? stackTrace = null,
        string? exceptionType = null,
        string? source = null,
        string? path = null,
        string? method = null,
        string? queryString = null,
        int? statusCode = null,
        Guid? userId = null,
        string? traceId = null,
        bool bypassDeduplication = false,
        CancellationToken cancellationToken = default);
}

public interface IFileStorage
{
    Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default);
    Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default);
    Task DeleteAsync(string key, CancellationToken cancellationToken = default);
    Files.UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime);
    string? CreatePresignedDownload(string key, TimeSpan lifetime);
    string? GetPublicUrl(string key);

    /// <summary>Every stored key starting with <paramref name="prefix"/>, which must not be empty.</summary>
    Task<IReadOnlyList<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default);
}

public interface IDocumentNumberSequence
{
    Task<long> NextAsync(string sequenceName, CancellationToken cancellationToken = default);
}
