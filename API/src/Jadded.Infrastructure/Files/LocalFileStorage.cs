using Microsoft.Extensions.Options;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Files;

namespace Jadded.Infrastructure.Files;

public sealed class LocalFileStorage(IOptions<FileStorageOptions> options) : IFileStorage, IPendingUploads
{
    private readonly string _root = Path.GetFullPath(options.Value.LocalRoot);
    private readonly string _publicBaseUrl = options.Value.PublicBaseUrl.TrimEnd('/');

    public bool IsTracking => false;

    public async Task<string> SaveAsync(string key, Stream content, string contentType, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        ArgumentNullException.ThrowIfNull(content);

        var path = ResolveSafePath(key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await using var file = File.Create(path);
        await content.CopyToAsync(file, cancellationToken);
        return key;
    }

    public Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken = default)
    {
        var path = ResolveSafePath(key);
        if (!File.Exists(path))
        {
            return Task.FromResult<Stream?>(null);
        }

        Stream stream = File.OpenRead(path);
        return Task.FromResult<Stream?>(stream);
    }

    public Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        var path = ResolveSafePath(key);
        if (File.Exists(path))
        {
            File.Delete(path);
        }

        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<string>> ListKeysAsync(string prefix, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(prefix);
        var clean = prefix.TrimStart('/');
        ArgumentException.ThrowIfNullOrWhiteSpace(clean, nameof(prefix));

        var slash = clean.LastIndexOf('/');
        var directory = ResolveSafePath(slash < 0 ? string.Empty : clean[..slash]);
        IReadOnlyList<string> keys = Directory.Exists(directory)
            ? [.. Directory.EnumerateFiles(directory, "*", SearchOption.AllDirectories)
                .Select(path => Path.GetRelativePath(_root, path).Replace(Path.DirectorySeparatorChar, '/'))
                .Where(key => key.StartsWith(clean, StringComparison.Ordinal))]
            : [];
        return Task.FromResult(keys);
    }

    public UploadTicket? CreatePresignedUpload(string key, string contentType, TimeSpan lifetime) => null;

    public string? CreatePresignedDownload(string key, TimeSpan lifetime) => GetPublicUrl(key);

    public string? GetPublicUrl(string key) =>
        string.IsNullOrWhiteSpace(_publicBaseUrl) || PrivateFileKeys.IsPrivate(key)
            ? null
            : $"{_publicBaseUrl}/{key.TrimStart('/')}";

    public Task ConfirmAsync(string key, CancellationToken ct = default) => Task.CompletedTask;

    private string ResolveSafePath(string key)
    {
        var combined = Path.GetFullPath(Path.Combine(_root, key.Replace('/', Path.DirectorySeparatorChar)));
        if (!combined.StartsWith(_root, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Invalid file key path.");
        }

        return combined;
    }
}
