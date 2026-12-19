using MediatR;
using Jadded.Application.Common.Bases;

namespace Jadded.Application.Features.Listings;

public sealed record ListingMediaFileInput(
    string FileName,
    Stream Content,
    long Length);

public sealed record UploadedListingMediaItemDto(
    string StorageKey,
    string Url,
    string ContentType,
    long SizeBytes);

public sealed record UploadListingMediaResponse(
    List<UploadedListingMediaItemDto> Files);

public sealed record UploadListingMediaRequest(
    List<ListingMediaFileInput> Files) : IRequest<Response<UploadListingMediaResponse>>;
