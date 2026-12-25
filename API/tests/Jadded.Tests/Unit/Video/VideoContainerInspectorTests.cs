using System.Text;
using Jadded.Application.Files;

namespace Jadded.Tests.Unit.Video;

public sealed class VideoContainerInspectorTests
{
    [Theory]
    [InlineData("isom", false, false, "video/mp4", "mp4")]
    [InlineData("mp42", true, false, "video/mp4", "mp4")]
    [InlineData("isom", false, true, "video/mp4", "mp4")]
    [InlineData("qt  ", false, false, "video/quicktime", "mov")]
    public void ReadsMp4AndMov(string brand, bool moovFirst, bool version1, string contentType, string extension)
    {
        var (result, _) = Inspect(VideoFiles.Mp4(12.5, brand, moovFirst, version1));

        Assert.Equal(VideoInspectionStatus.Ok, result.Status);
        Assert.Equal(contentType, result.ContentType);
        Assert.Equal(extension, result.Extension);
        Assert.Equal(12.5, result.DurationSeconds, 3);
    }

    [Fact]
    public void ReadsWebM_AndAFragmentedMp4ByItsExtendsHeader()
    {
        var webm = Inspect(VideoFiles.WebM(29.5)).Result;
        var fragmented = Inspect(VideoFiles.Mp4(0, fragmentSeconds: 7)).Result;

        Assert.Equal((VideoInspectionStatus.Ok, "video/webm", "webm"), (webm.Status, webm.ContentType, webm.Extension));
        Assert.Equal(29.5, webm.DurationSeconds, 3);
        Assert.Equal(VideoInspectionStatus.Ok, fragmented.Status);
        Assert.Equal(7, fragmented.DurationSeconds, 3);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void BlanksLocationInPlace_AndTheFileStillReads(bool moovFirst)
    {
        var original = VideoFiles.Mp4(location: true, metadataTrack: true, moovFirst: moovFirst);

        var (result, cleaned) = Inspect(original);

        Assert.Equal(VideoInspectionStatus.Ok, result.Status);
        Assert.Equal(original.Length, cleaned.Length);
        var text = Encoding.Latin1.GetString(cleaned);
        Assert.DoesNotContain("31.2156", text, StringComparison.Ordinal);
        Assert.DoesNotContain("quicktime.location", text, StringComparison.Ordinal);
        Assert.DoesNotContain("udta", text, StringComparison.Ordinal);
        Assert.Contains(VideoFiles.Frames, text, StringComparison.Ordinal);
        Assert.Equal(VideoInspectionStatus.Ok, Inspect(cleaned).Result.Status);
    }

    [Fact]
    public void VoidsWebMTags_AndTheFileStillReads()
    {
        var original = VideoFiles.WebM(location: true);

        var (result, cleaned) = Inspect(original);

        Assert.Equal(VideoInspectionStatus.Ok, result.Status);
        Assert.Equal(original.Length, cleaned.Length);
        Assert.DoesNotContain("31.2156", Encoding.Latin1.GetString(cleaned), StringComparison.Ordinal);
        Assert.Equal(VideoInspectionStatus.Ok, Inspect(cleaned).Result.Status);
    }

    [Fact]
    public void RefusesWhatItCannotRead()
    {
        var mp4 = VideoFiles.Mp4();
        byte[][] unreadable =
        [
            VideoFiles.Mp4(0),
            VideoFiles.Mp4(handler: "soun"),
            VideoFiles.Mp4(handler: null),
            mp4[..^20],
            // A box claiming far more than the file holds, and one smaller than its own header.
            [.. mp4, .. VideoFiles.U32(uint.MaxValue), .. "free"u8],
            [.. mp4, .. VideoFiles.U32(4), .. "free"u8],
            // A 64-bit size past the end of anything.
            [.. mp4, .. VideoFiles.U32(1), .. "free"u8, .. Enumerable.Repeat((byte)0xFF, 8)],
            // Far more boxes than any phone writes.
            [.. mp4, .. Enumerable.Range(0, 30_000).SelectMany(_ => VideoFiles.Box("free"))],
            // A metadata track whose sample table cannot be followed.
            [.. mp4[..^0], .. VideoFiles.Box("moov", VideoFiles.Box("trak", VideoFiles.Box("mdia", VideoFiles.Box("hdlr", new byte[8], "meta"u8.ToArray()))))],
            VideoFiles.WebM(seconds: null),
            VideoFiles.WebM(seconds: double.NaN),
            VideoFiles.WebM(trackType: 2),
            VideoFiles.WebM()[..^5],
        ];

        foreach (var file in unreadable)
        {
            Assert.Equal(VideoInspectionStatus.Unreadable, Inspect(file).Result.Status);
        }

        byte[][] notVideo =
        [
            [0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0],
            "plain text that is long enough"u8.ToArray(),
            [1, 2, 3],
            VideoFiles.Mp4(brand: "heic"),
            VideoFiles.WebM(docType: "matroska"),
        ];

        foreach (var file in notVideo)
        {
            Assert.Equal(VideoInspectionStatus.NotVideo, Inspect(file).Result.Status);
        }
    }

    [Fact]
    public void RandomDamage_NeverThrows()
    {
        var random = new Random(38);
        byte[][] sources = [VideoFiles.Mp4(location: true, metadataTrack: true), VideoFiles.WebM(location: true)];

        for (var round = 0; round < 4_000; round++)
        {
            var file = sources[round % 2].ToArray();
            for (var change = 0; change < 1 + (round % 6); change++)
            {
                file[random.Next(file.Length)] = (byte)random.Next(256);
            }

            Assert.Equal(file.Length, Inspect(file).Cleaned.Length);
        }
    }

    private static (VideoInspection Result, byte[] Cleaned) Inspect(byte[] file)
    {
        using var stream = new MemoryStream(file.ToArray());
        var result = VideoContainerInspector.Sanitize(stream);
        return (result, stream.ToArray());
    }
}
