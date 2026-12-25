using Jadded.Application.Files;

namespace Jadded.Tests.Unit;

/// <summary>Stores what it was given, for tests about storage rules rather than pixels.</summary>
internal sealed class PassThroughImages : IImageProcessor
{
    public Task<ProcessedImage> SanitizeAsync(byte[] original, string contentType, bool withThumbnail, CancellationToken cancellationToken) =>
        Task.FromResult(new ProcessedImage(ImageProcessStatus.Ok, original, null));

    public Task<byte[]?> CreateThumbnailAsync(byte[] original, CancellationToken cancellationToken) =>
        Task.FromResult<byte[]?>(null);
}
