using System.Buffers.Binary;
using System.Text;

namespace Jadded.Application.Files;

public enum VideoInspectionStatus
{
    Ok,

    /// <summary>Not MP4, MOV or WebM by content.</summary>
    NotVideo,

    /// <summary>The container is damaged, or has no readable duration or video track.</summary>
    Unreadable,
}

public sealed record VideoInspection(
    VideoInspectionStatus Status,
    string ContentType = "",
    string Extension = "",
    double DurationSeconds = 0);

/// <summary>
/// Reads duration and tracks from an MP4, MOV or WebM file without decoding it (STORY-038, R68), and blanks
/// location and other metadata in place, so no offset moves. Box counts, depth and sizes are bounded and
/// nothing larger than a small buffer is read into memory.
/// </summary>
public static class VideoContainerInspector
{
    private const int MaxDepth = 8;
    private const int MaxElements = 20_000;
    private const int MaxSamples = 200_000;
    private const int BufferSize = 64 * 1024;

    private static readonly HashSet<string> ImageBrands =
        new(StringComparer.Ordinal) { "heic", "heix", "hevc", "heim", "heis", "mif1", "msf1", "avif", "avis" };

    /// <param name="file">Seekable and writable; it is changed in place.</param>
    public static VideoInspection Sanitize(Stream file)
    {
        ArgumentNullException.ThrowIfNull(file);

        var head = new byte[12];
        file.Position = 0;
        if (file.ReadAtLeast(head, head.Length, throwOnEndOfStream: false) < head.Length)
        {
            return new VideoInspection(VideoInspectionStatus.NotVideo);
        }

        try
        {
            if (head.AsSpan(4, 4).SequenceEqual("ftyp"u8))
            {
                var brand = Encoding.ASCII.GetString(head, 8, 4);
                return ImageBrands.Contains(brand) ? new VideoInspection(VideoInspectionStatus.NotVideo) : new Mp4(file).Run(brand);
            }

            return BinaryPrimitives.ReadUInt32BigEndian(head) == Webm.EbmlHeader
                ? new Webm(file).Run()
                : new VideoInspection(VideoInspectionStatus.NotVideo);
        }
        catch (InvalidDataException)
        {
            return new VideoInspection(VideoInspectionStatus.Unreadable);
        }
        catch (EndOfStreamException)
        {
            return new VideoInspection(VideoInspectionStatus.Unreadable);
        }
    }

    private static void Zero(Stream file, long offset, long length)
    {
        var zeros = new byte[(int)Math.Min(BufferSize, Math.Max(0, length))];
        file.Position = offset;
        while (length > 0)
        {
            var count = (int)Math.Min(zeros.Length, length);
            file.Write(zeros, 0, count);
            length -= count;
        }
    }

    private static byte[] Read(Stream file, long offset, int count)
    {
        var buffer = new byte[count];
        file.Position = offset;
        file.ReadExactly(buffer);
        return buffer;
    }

    private sealed record Box(string Type, long Start, long Header, long Size)
    {
        public long Body => Start + Header;
        public long End => Start + Size;
        public long BodyLength => Size - Header;
    }

    private sealed class Mp4(Stream file)
    {
        private readonly List<(long Start, long End)> _mediaData = [];
        private readonly List<Box> _metadataTracks = [];
        private int _boxes;
        private uint _timescale;
        private ulong _duration;
        private ulong _fragmentDuration;
        private bool _hasVideo;
        private bool _fragmented;
        private bool _hasMovie;

        public VideoInspection Run(string brand)
        {
            var top = Children(0, file.Length);
            _mediaData.AddRange(top.Where(b => b.Type == "mdat").Select(b => (b.Body, b.End)));

            foreach (var box in top)
            {
                switch (box.Type)
                {
                    case "moov":
                        _hasMovie = true;
                        Movie(box, 1);
                        break;
                    case "moof":
                        _fragmented = true;
                        Scrub(box, 1);
                        break;
                    case "udta" or "meta" or "uuid":
                        Blank(box);
                        break;
                }
            }

            var duration = _duration != 0 ? _duration : _fragmentDuration;
            if (!_hasMovie || !_hasVideo || _timescale == 0 || duration == 0)
            {
                return new VideoInspection(VideoInspectionStatus.Unreadable);
            }

            // Samples of a metadata track in a fragmented file cannot be located, so such a file is refused.
            if (_metadataTracks.Count > 0 && _fragmented)
            {
                return new VideoInspection(VideoInspectionStatus.Unreadable);
            }

            foreach (var track in _metadataTracks)
            {
                BlankSamples(track);
                Blank(track);
            }

            var quickTime = brand == "qt  ";
            return new VideoInspection(
                VideoInspectionStatus.Ok,
                quickTime ? "video/quicktime" : "video/mp4",
                quickTime ? "mov" : "mp4",
                (double)duration / _timescale);
        }

        private List<Box> Children(long start, long end)
        {
            var boxes = new List<Box>();
            var position = start;
            while (end - position >= 8)
            {
                if (++_boxes > MaxElements)
                {
                    throw new InvalidDataException("Too many boxes.");
                }

                var head = Read(file, position, 8);
                long size = BinaryPrimitives.ReadUInt32BigEndian(head);
                long header = 8;
                if (size == 1)
                {
                    var large = BinaryPrimitives.ReadUInt64BigEndian(Read(file, position + 8, 8));
                    size = large > long.MaxValue ? -1 : (long)large;
                    header = 16;
                }
                else if (size == 0)
                {
                    size = end - position;
                }

                if (size < header || size > end - position)
                {
                    throw new InvalidDataException("A box does not fit its parent.");
                }

                boxes.Add(new Box(Encoding.Latin1.GetString(head, 4, 4), position, header, size));
                position += size;
            }

            return boxes;
        }

        private void Movie(Box movie, int depth)
        {
            foreach (var box in Children(movie.Body, movie.End))
            {
                switch (box.Type)
                {
                    case "mvhd":
                        (_timescale, _duration) = MovieHeader(box);
                        break;
                    case "trak":
                        Track(box);
                        break;
                    case "mvex":
                        _fragmented = true;
                        foreach (var extend in Children(box.Body, box.End).Where(b => b.Type == "mehd"))
                        {
                            _fragmentDuration = Versioned(extend, 4, 8);
                        }

                        break;
                    case "udta" or "meta" or "uuid":
                        Blank(box);
                        break;
                    default:
                        if (depth < MaxDepth && box.Type == "moov")
                        {
                            Movie(box, depth + 1);
                        }

                        break;
                }
            }
        }

        private void Track(Box track)
        {
            string? handler = null;
            foreach (var box in Children(track.Body, track.End))
            {
                if (box.Type == "mdia")
                {
                    foreach (var child in Children(box.Body, box.End))
                    {
                        if (child.Type == "hdlr" && child.BodyLength >= 12)
                        {
                            handler = Encoding.Latin1.GetString(Read(file, child.Body + 8, 4));
                        }
                    }
                }
            }

            Scrub(track, 1);
            if (handler == "vide")
            {
                _hasVideo = true;
            }
            else if (handler != "soun")
            {
                _metadataTracks.Add(track);
            }
        }

        /// <summary>Blanks metadata boxes anywhere below a track or fragment.</summary>
        private void Scrub(Box parent, int depth)
        {
            foreach (var box in Children(parent.Body, parent.End))
            {
                if (box.Type is "udta" or "meta" or "uuid")
                {
                    Blank(box);
                }
                else if (depth < MaxDepth && box.Type is "mdia" or "minf" or "traf")
                {
                    Scrub(box, depth + 1);
                }
            }
        }

        private void Blank(Box box)
        {
            file.Position = box.Start + 4;
            file.Write("free"u8);
            Zero(file, box.Body, box.BodyLength);
        }

        private (uint Timescale, ulong Duration) MovieHeader(Box box)
        {
            var version = Read(file, box.Body, 1)[0];
            var needed = version == 1 ? 32 : 20;
            if (box.BodyLength < needed)
            {
                throw new InvalidDataException("Short movie header.");
            }

            var body = Read(file, box.Body, needed);
            if (version == 1)
            {
                var longDuration = BinaryPrimitives.ReadUInt64BigEndian(body.AsSpan(24));
                return (BinaryPrimitives.ReadUInt32BigEndian(body.AsSpan(20)), longDuration == ulong.MaxValue ? 0 : longDuration);
            }

            var duration = BinaryPrimitives.ReadUInt32BigEndian(body.AsSpan(16));
            return (BinaryPrimitives.ReadUInt32BigEndian(body.AsSpan(12)), duration == uint.MaxValue ? 0UL : duration);
        }

        private ulong Versioned(Box box, int offset, int longSize)
        {
            var version = Read(file, box.Body, 1)[0];
            var size = version == 1 ? longSize : 4;
            if (box.BodyLength < offset + size)
            {
                throw new InvalidDataException("Short box.");
            }

            var value = Read(file, box.Body + offset, size);
            return version == 1 ? BinaryPrimitives.ReadUInt64BigEndian(value) : BinaryPrimitives.ReadUInt32BigEndian(value);
        }

        /// <summary>A metadata track keeps its samples (GPS readings) in the media data, so those are zeroed too.</summary>
        private void BlankSamples(Box track)
        {
            var tables = new Dictionary<string, Box>(StringComparer.Ordinal);
            foreach (var mdia in Children(track.Body, track.End).Where(b => b.Type == "mdia"))
            {
                foreach (var minf in Children(mdia.Body, mdia.End).Where(b => b.Type == "minf"))
                {
                    foreach (var stbl in Children(minf.Body, minf.End).Where(b => b.Type == "stbl"))
                    {
                        foreach (var table in Children(stbl.Body, stbl.End))
                        {
                            tables[table.Type] = table;
                        }
                    }
                }
            }

            if (!tables.TryGetValue("stsz", out var sizes)
                || !tables.TryGetValue("stsc", out var map)
                || (!tables.TryGetValue("stco", out var offsets) && !tables.TryGetValue("co64", out offsets)))
            {
                throw new InvalidDataException("A metadata track without a sample table.");
            }

            var fixedSize = UInt32(sizes, 4);
            var sampleCount = UInt32(sizes, 8);
            var sampleSizes = fixedSize == 0 ? Table(sizes, 12, sampleCount, 4) : [];
            var runs = Table(map, 8, UInt32(map, 4), 12);
            var chunkCount = UInt32(offsets, 4);
            var width = offsets.Type == "co64" ? 8 : 4;
            var chunks = Table(offsets, 8, chunkCount, width);
            if (sampleCount > MaxSamples)
            {
                throw new InvalidDataException("Too many samples.");
            }

            uint sample = 0;
            var run = 0;
            for (var chunk = 0; chunk < chunkCount && sample < sampleCount && runs.Length > 0; chunk++)
            {
                while (run + 1 < runs.Length / 12 && BinaryPrimitives.ReadUInt32BigEndian(runs.AsSpan((run + 1) * 12)) <= chunk + 1)
                {
                    run++;
                }

                var perChunk = BinaryPrimitives.ReadUInt32BigEndian(runs.AsSpan((run * 12) + 4));
                long length = 0;
                for (uint i = 0; i < perChunk && sample < sampleCount; i++, sample++)
                {
                    length += fixedSize != 0 ? fixedSize : BinaryPrimitives.ReadUInt32BigEndian(sampleSizes.AsSpan((int)sample * 4));
                }

                var start = width == 8
                    ? (long)Math.Min(BinaryPrimitives.ReadUInt64BigEndian(chunks.AsSpan(chunk * 8)), (ulong)file.Length)
                    : BinaryPrimitives.ReadUInt32BigEndian(chunks.AsSpan(chunk * 4));
                var end = start + Math.Min(length, file.Length);

                // Only media data is touched, so a forged offset cannot damage the structure.
                foreach (var (from, to) in _mediaData)
                {
                    var overlapStart = Math.Max(start, from);
                    var overlapEnd = Math.Min(end, to);
                    if (overlapEnd > overlapStart)
                    {
                        Zero(file, overlapStart, overlapEnd - overlapStart);
                    }
                }
            }
        }

        private uint UInt32(Box box, int offset) =>
            box.BodyLength >= offset + 4
                ? BinaryPrimitives.ReadUInt32BigEndian(Read(file, box.Body + offset, 4))
                : throw new InvalidDataException("Short table.");

        private byte[] Table(Box box, int offset, uint count, int width) =>
            count <= MaxSamples && box.BodyLength >= offset + ((long)count * width)
                ? Read(file, box.Body + offset, (int)count * width)
                : throw new InvalidDataException("A table larger than its box.");
    }

    private sealed class Webm(Stream file)
    {
        public const uint EbmlHeader = 0x1A45DFA3;

        private const uint DocType = 0x4282;
        private const uint Segment = 0x18538067;
        private const uint Info = 0x1549A966;
        private const uint TimecodeScale = 0x2AD7B1;
        private const uint Duration = 0x4489;
        private const uint Tracks = 0x1654AE6B;
        private const uint TrackEntry = 0xAE;
        private const uint TrackType = 0x83;
        private const uint Tags = 0x1254C367;
        private const uint Attachments = 0x1941A469;

        private int _elements;

        public VideoInspection Run()
        {
            var top = Children(0, file.Length);
            var header = top.FirstOrDefault(e => e.Id == EbmlHeader);
            var segment = top.FirstOrDefault(e => e.Id == Segment);
            if (header is null
                || !Children(header.Body, header.End).Any(e => e.Id == DocType && Text(e) == "webm"))
            {
                return new VideoInspection(VideoInspectionStatus.NotVideo);
            }

            if (segment is null)
            {
                return new VideoInspection(VideoInspectionStatus.Unreadable);
            }

            double duration = 0;
            ulong scale = 1_000_000;
            var hasVideo = false;
            var remove = new List<Element>();

            foreach (var element in Children(segment.Body, segment.End))
            {
                switch (element.Id)
                {
                    case Info:
                        foreach (var child in Children(element.Body, element.End))
                        {
                            if (child.Id == TimecodeScale)
                            {
                                scale = Unsigned(child);
                            }
                            else if (child.Id == Duration)
                            {
                                duration = Float(child);
                            }
                        }

                        break;
                    case Tracks:
                        hasVideo |= Children(element.Body, element.End)
                            .Where(e => e.Id == TrackEntry)
                            .Any(entry => Children(entry.Body, entry.End).Any(e => e.Id == TrackType && Unsigned(e) == 1));
                        break;
                    case Tags or Attachments:
                        remove.Add(element);
                        break;
                }
            }

            var seconds = duration * scale / 1_000_000_000d;
            if (!hasVideo || !double.IsFinite(seconds) || seconds <= 0)
            {
                return new VideoInspection(VideoInspectionStatus.Unreadable);
            }

            foreach (var element in remove)
            {
                Void(element);
            }

            return new VideoInspection(VideoInspectionStatus.Ok, "video/webm", "webm", seconds);
        }

        private List<Element> Children(long start, long end)
        {
            var elements = new List<Element>();
            var position = start;
            while (position < end)
            {
                if (++_elements > MaxElements)
                {
                    throw new InvalidDataException("Too many elements.");
                }

                var (id, idLength) = Vint(position, keepMarker: true, maxLength: 4);
                var (size, sizeLength) = Vint(position + idLength, keepMarker: false, maxLength: 8);
                var header = idLength + sizeLength;
                var unknown = size == (1UL << (7 * sizeLength)) - 1;

                // Only the segment may be open-ended: anything after an open cluster could not be checked.
                if (unknown && id != Segment)
                {
                    throw new InvalidDataException("An element of unknown size.");
                }

                var total = unknown ? end - position : header + (long)Math.Min(size, long.MaxValue / 2);
                if (total > end - position)
                {
                    throw new InvalidDataException("An element does not fit its parent.");
                }

                elements.Add(new Element((uint)id, position, header, total));
                position += total;
            }

            return elements;
        }

        private (ulong Value, int Length) Vint(long position, bool keepMarker, int maxLength)
        {
            var first = Read(file, position, 1)[0];
            var length = 1;
            var marker = 0x80;
            while (marker != 0 && (first & marker) == 0)
            {
                marker >>= 1;
                length++;
            }

            if (marker == 0 || length > maxLength)
            {
                throw new InvalidDataException("A bad variable length number.");
            }

            ulong value = keepMarker ? first : (ulong)(first & (marker - 1));
            if (length > 1)
            {
                foreach (var next in Read(file, position + 1, length - 1))
                {
                    value = (value << 8) | next;
                }
            }

            return (value, length);
        }

        private string Text(Element e) =>
            e.BodyLength is > 0 and <= 32 ? Encoding.ASCII.GetString(Read(file, e.Body, (int)e.BodyLength)).TrimEnd('\0') : string.Empty;

        private ulong Unsigned(Element e)
        {
            if (e.BodyLength is < 1 or > 8)
            {
                throw new InvalidDataException("A bad integer.");
            }

            ulong value = 0;
            foreach (var next in Read(file, e.Body, (int)e.BodyLength))
            {
                value = (value << 8) | next;
            }

            return value;
        }

        private double Float(Element e) =>
            e.BodyLength switch
            {
                4 => BinaryPrimitives.ReadSingleBigEndian(Read(file, e.Body, 4)),
                8 => BinaryPrimitives.ReadDoubleBigEndian(Read(file, e.Body, 8)),
                _ => throw new InvalidDataException("A bad float."),
            };

        /// <summary>Turns the element into padding of the same total size.</summary>
        private void Void(Element e)
        {
            var width = e.Size >= 9 ? 8 : 1;
            var payload = (ulong)(e.Size - 1 - width);
            var head = new byte[1 + width];
            head[0] = 0xEC;
            var encoded = payload | (1UL << (7 * width));
            for (var i = width; i >= 1; i--)
            {
                head[i] = (byte)encoded;
                encoded >>= 8;
            }

            file.Position = e.Start;
            file.Write(head);
            Zero(file, e.Start + head.Length, e.Size - head.Length);
        }

        private sealed record Element(uint Id, long Start, long Header, long Size)
        {
            public long Body => Start + Header;
            public long End => Start + Size;
            public long BodyLength => Size - Header;
        }
    }
}
