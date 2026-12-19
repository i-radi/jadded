using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;

namespace Jadded.Api.Controllers;

[Route("api/listings")]
[Authorize]
public sealed class ListingsController : AppControllerBase
{
    [HttpPost("media")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [RequestSizeLimit(52_428_800)]
    [RequestFormLimits(MultipartBodyLengthLimit = 52_428_800)]
    [ProducesResponseType<ApiResponse<UploadListingMediaResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> UploadMedia([FromForm] List<IFormFile>? files, CancellationToken ct)
    {
        var fileList = files ?? [];
        var openedStreams = new List<Stream>(fileList.Count);
        try
        {
            var inputs = new List<ListingMediaFileInput>(fileList.Count);
            foreach (var file in fileList)
            {
                var stream = file.OpenReadStream();
                openedStreams.Add(stream);
                inputs.Add(new ListingMediaFileInput(file.FileName, stream, file.Length));
            }

            return NewResult(await Mediator.Send(new UploadListingMediaRequest(inputs), ct));
        }
        finally
        {
            foreach (var stream in openedStreams)
            {
                await stream.DisposeAsync();
            }
        }
    }

    [HttpGet("media/{ownerId:regex(^[[a-f0-9]]{{32}}$)}/{fileName:regex(^[[a-f0-9]]{{32}}\\.(jpg|png|webp)$)}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMedia(
        string ownerId,
        string fileName,
        [FromServices] IFileStorage fileStorage,
        CancellationToken ct)
    {
        var storageKey = $"listings/{ownerId}/{fileName}";
        var stream = await fileStorage.OpenReadAsync(storageKey, ct);
        if (stream is null)
        {
            return NotFound(ApiErrorResponse.Create(
                ApiErrorCodes.NotFound,
                "Media file not found.",
                requestId: HttpContext.TraceIdentifier));
        }

        Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        var contentType = Path.GetExtension(fileName).ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg",
        };

        return File(stream, contentType);
    }
}
