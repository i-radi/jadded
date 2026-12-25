namespace Jadded.Application.Files;

public enum ImageProcessStatus
{
    Ok,
    Invalid,
    DimensionsTooLarge,
}

/// <summary>A photo re-encoded without metadata, upright. The thumbnail is null when not asked for or not made.</summary>
public sealed record ProcessedImage(ImageProcessStatus Status, byte[] Content, byte[]? Thumbnail);

public interface IImageProcessor
{
    /// <summary>Longest side accepted before decoding.</summary>
    const int MaxSide = 8000;

    const int ThumbnailSide = 640;

    /// <summary>
    /// Applies the EXIF orientation and drops all metadata. The format is kept.
    /// </summary>
    Task<ProcessedImage> SanitizeAsync(byte[] original, string contentType, bool withThumbnail, CancellationToken cancellationToken);

    /// <summary>A JPEG thumbnail of a stored photo, or null when it cannot be decoded.</summary>
    Task<byte[]?> CreateThumbnailAsync(byte[] original, CancellationToken cancellationToken);
}
