using System.Buffers.Binary;
using System.Text;

namespace Jadded.Tests.Unit.Video;

/// <summary>The smallest MP4, MOV and WebM files the inspector accepts, and ways to break them.</summary>
internal static class VideoFiles
{
    public const string Gps = "+31.2156+029.9420/";
    public const string GpsSamples = "GPS-READING-31.2156";
    public const string Frames = "video-frames-stay-as-they-are";

    public static byte[] Mp4(
        double seconds = 12,
        string brand = "isom",
        bool moovFirst = false,
        bool version1 = false,
        string? handler = "vide",
        bool location = false,
        bool metadataTrack = false,
        double? fragmentSeconds = null)
    {
        var ftyp = Box("ftyp", Ascii(brand), U32(0), Ascii("isom"));
        var media = Box("mdat", Ascii(Frames), Ascii(GpsSamples));

        byte[] Movie(uint samplesAt)
        {
            const uint Timescale = 1000;
            var duration = (uint)(seconds * Timescale);
            var header = version1
                ? Box("mvhd", [1, 0, 0, 0], U64(0), U64(0), U32(Timescale), U64(duration), new byte[80])
                : Box("mvhd", [0, 0, 0, 0], U32(0), U32(0), U32(Timescale), U32(duration), new byte[80]);
            var parts = new List<byte[]> { header };
            if (handler is not null)
            {
                parts.Add(Box("trak", Box("tkhd", new byte[84]), Box("mdia", Handler(handler))));
            }

            if (metadataTrack)
            {
                var tables = Box(
                    "stbl",
                    Box("stsz", U32(0), U32((uint)GpsSamples.Length), U32(1)),
                    Box("stsc", U32(0), U32(1), U32(1), U32(1), U32(1)),
                    Box("stco", U32(0), U32(1), U32(samplesAt)));
                parts.Add(Box("trak", Box("mdia", Handler("meta"), Box("minf", tables))));
            }

            if (fragmentSeconds is { } fragment)
            {
                parts.Add(Box("mvex", Box("mehd", U32(0), U32((uint)(fragment * Timescale)))));
            }

            if (location)
            {
                parts.Add(Box("udta", Box("\u00A9xyz", Ascii(Gps))));
                parts.Add(Box("meta", U32(0), Ascii("com.apple.quicktime.location.ISO6709" + Gps)));
            }

            return Box("moov", [.. parts]);
        }

        if (!moovFirst)
        {
            return Join(ftyp, media, Movie((uint)(ftyp.Length + 8 + Frames.Length)));
        }

        var length = Movie(0).Length;
        return Join(ftyp, Movie((uint)(ftyp.Length + length + 8 + Frames.Length)), media);
    }

    public static byte[] WebM(double? seconds = 12, string docType = "webm", int trackType = 1, bool location = false)
    {
        var info = new List<byte[]> { Element([0x2A, 0xD7, 0xB1], [0x0F, 0x42, 0x40]) };
        if (seconds is { } value)
        {
            var raw = new byte[8];
            BinaryPrimitives.WriteDoubleBigEndian(raw, value * 1000);
            info.Add(Element([0x44, 0x89], raw));
        }

        var segment = new List<byte[]>
        {
            Element([0x15, 0x49, 0xA9, 0x66], [.. info]),
            Element([0x16, 0x54, 0xAE, 0x6B], Element([0xAE], Element([0x83], [(byte)trackType]))),
            Element([0x1F, 0x43, 0xB6, 0x75], Ascii(Frames)),
        };
        if (location)
        {
            segment.Add(Element([0x12, 0x54, 0xC3, 0x67], Ascii("LOCATION" + Gps)));
        }

        return Join(
            Element([0x1A, 0x45, 0xDF, 0xA3], Element([0x42, 0x82], Ascii(docType))),
            Element([0x18, 0x53, 0x80, 0x67], [.. segment]));
    }

    public static byte[] Box(string type, params byte[][] parts)
    {
        var body = Join(parts);
        return Join(U32((uint)(body.Length + 8)), Encoding.Latin1.GetBytes(type), body);
    }

    public static byte[] U32(uint value)
    {
        var bytes = new byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(bytes, value);
        return bytes;
    }

    private static byte[] U64(ulong value)
    {
        var bytes = new byte[8];
        BinaryPrimitives.WriteUInt64BigEndian(bytes, value);
        return bytes;
    }

    private static byte[] Handler(string type) => Box("hdlr", U32(0), U32(0), Ascii(type), new byte[13]);

    private static byte[] Element(byte[] id, params byte[][] parts)
    {
        var body = Join(parts);
        var size = U64((ulong)body.Length);
        size[0] = 0x01;
        return Join(id, size, body);
    }

    private static byte[] Ascii(string text) => Encoding.ASCII.GetBytes(text);

    private static byte[] Join(params byte[][] parts) => [.. parts.SelectMany(p => p)];
}
