using Jadded.Application.Files;
using SkiaSharp;

namespace Jadded.Infrastructure.Files;

/// <summary>Decoding and re-encoding is what removes EXIF, XMP and every other block: only pixels survive.</summary>
public sealed class SkiaImageProcessor : IImageProcessor, IDisposable
{
    private const int PhotoQuality = 90;
    private const int ThumbnailQuality = 75;

    // Decoded pixels live outside the managed heap (up to 256 MB each), so only a few are decoded at once.
    private readonly SemaphoreSlim _gate = new(2);

    public async Task<ProcessedImage> SanitizeAsync(
        byte[] original,
        string contentType,
        bool withThumbnail,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(original);

        await _gate.WaitAsync(cancellationToken);
        try
        {
            var (status, bitmap) = Decode(original);
            if (bitmap is null)
            {
                return new ProcessedImage(status, [], null);
            }

            using (bitmap)
            {
                var format = contentType switch
                {
                    "image/png" => SKEncodedImageFormat.Png,
                    "image/webp" => SKEncodedImageFormat.Webp,
                    _ => SKEncodedImageFormat.Jpeg,
                };
                var content = Encode(bitmap, format, PhotoQuality);
                if (content is null)
                {
                    return new ProcessedImage(ImageProcessStatus.Invalid, [], null);
                }

                return new ProcessedImage(ImageProcessStatus.Ok, content, withThumbnail ? Thumbnail(bitmap) : null);
            }
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<byte[]?> CreateThumbnailAsync(byte[] original, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(original);

        await _gate.WaitAsync(cancellationToken);
        try
        {
            var (_, bitmap) = Decode(original);
            using (bitmap)
            {
                return bitmap is null ? null : Thumbnail(bitmap);
            }
        }
        finally
        {
            _gate.Release();
        }
    }

    public void Dispose() => _gate.Dispose();

    /// <summary>An upright sRGB bitmap.</summary>
    private static (ImageProcessStatus Status, SKBitmap? Bitmap) Decode(byte[] original)
    {
        using var data = SKData.CreateCopy(original);
        using var codec = SKCodec.Create(data);
        if (codec is null || codec.Info.Width <= 0 || codec.Info.Height <= 0)
        {
            return (ImageProcessStatus.Invalid, null);
        }

        // Checked on the header alone, before any pixel memory is allocated.
        if (codec.Info.Width > IImageProcessor.MaxSide || codec.Info.Height > IImageProcessor.MaxSide)
        {
            return (ImageProcessStatus.DimensionsTooLarge, null);
        }

        using var srgb = SKColorSpace.CreateSrgb();
        var info = new SKImageInfo(codec.Info.Width, codec.Info.Height, SKImageInfo.PlatformColorType, SKAlphaType.Premul, srgb);
        var bitmap = new SKBitmap(info);
        var result = codec.GetPixels(info, bitmap.GetPixels());
        if (result is not (SKCodecResult.Success or SKCodecResult.IncompleteInput))
        {
            bitmap.Dispose();
            return (ImageProcessStatus.Invalid, null);
        }

        if (codec.EncodedOrigin == SKEncodedOrigin.TopLeft)
        {
            return (ImageProcessStatus.Ok, bitmap);
        }

        using (bitmap)
        {
            return (ImageProcessStatus.Ok, Upright(bitmap, codec.EncodedOrigin));
        }
    }

    private static SKBitmap Upright(SKBitmap source, SKEncodedOrigin origin)
    {
        float w = source.Width;
        float h = source.Height;
        var turned = origin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop
            or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;

        // x' = scaleX*x + skewX*y + transX, y' = skewY*x + scaleY*y + transY
        var matrix = origin switch
        {
            SKEncodedOrigin.TopRight => new SKMatrix(-1, 0, w, 0, 1, 0, 0, 0, 1),
            SKEncodedOrigin.BottomRight => new SKMatrix(-1, 0, w, 0, -1, h, 0, 0, 1),
            SKEncodedOrigin.BottomLeft => new SKMatrix(1, 0, 0, 0, -1, h, 0, 0, 1),
            SKEncodedOrigin.LeftTop => new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1),
            SKEncodedOrigin.RightTop => new SKMatrix(0, -1, h, 1, 0, 0, 0, 0, 1),
            SKEncodedOrigin.RightBottom => new SKMatrix(0, -1, h, -1, 0, w, 0, 0, 1),
            SKEncodedOrigin.LeftBottom => new SKMatrix(0, 1, 0, -1, 0, w, 0, 0, 1),
            _ => SKMatrix.Identity,
        };

        var target = new SKBitmap(turned
            ? source.Info.WithSize(source.Height, source.Width)
            : source.Info);
        target.Erase(SKColors.Transparent);
        using var canvas = new SKCanvas(target);
        canvas.SetMatrix(matrix);
        Draw(canvas, source);
        canvas.Flush();
        return target;
    }

    private static void Draw(SKCanvas canvas, SKBitmap bitmap)
    {
        using var image = SKImage.FromBitmap(bitmap);
        canvas.DrawImage(image, 0, 0, new SKSamplingOptions(SKFilterMode.Nearest));
    }

    private static byte[]? Thumbnail(SKBitmap bitmap)
    {
        var scale = Math.Min(1.0, (double)IImageProcessor.ThumbnailSide / Math.Max(bitmap.Width, bitmap.Height));
        var info = bitmap.Info.WithSize(
            Math.Max(1, (int)Math.Round(bitmap.Width * scale)),
            Math.Max(1, (int)Math.Round(bitmap.Height * scale)));

        using var resized = bitmap.Resize(info, new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));
        if (resized is null)
        {
            return null;
        }

        // JPEG has no transparency: transparent areas become white, not black.
        using var flat = new SKBitmap(info);
        flat.Erase(SKColors.White);
        using (var canvas = new SKCanvas(flat))
        {
            Draw(canvas, resized);
        }

        return Encode(flat, SKEncodedImageFormat.Jpeg, ThumbnailQuality);
    }

    private static byte[]? Encode(SKBitmap bitmap, SKEncodedImageFormat format, int quality)
    {
        // The pixels are already sRGB; without a colour space the encoder writes no ICC profile block.
        using var untagged = new SKBitmap();
        if (!untagged.InstallPixels(bitmap.Info.WithColorSpace(null), bitmap.GetPixels(), bitmap.RowBytes))
        {
            return null;
        }

        using var encoded = untagged.Encode(format, quality);
        return encoded?.ToArray();
    }
}
