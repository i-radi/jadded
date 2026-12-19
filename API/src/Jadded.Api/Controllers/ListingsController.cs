using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;

namespace Jadded.Api.Controllers;

[Route("api/listings")]
[Authorize]
public sealed class ListingsController : AppControllerBase
{
    [HttpGet("quota")]
    [ProducesResponseType<ApiResponse<SellerQuotaStatusDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetQuota(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetSellerQuotaRequest(), ct));

    [HttpGet("mine")]
    [ProducesResponseType<ApiResponse<PagedResult<SellerListingSummaryDto>>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ListMine(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(new ListMyListingsRequest(page, pageSize, status, search), ct));

    [HttpGet("{id:guid}/manage")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetManaged(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetManagedListingRequest(id), ct));

    [HttpPost]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Create(CreateListingBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new CreateListingRequest(
                body.CategoryId,
                body.DistrictId,
                body.Title,
                body.Description,
                body.PriceEgp,
                body.IsNegotiable,
                body.Condition,
                body.DefectDescription,
                body.HasDelivery,
                body.AttributesJson,
                body.Photos),
            ct));

    [HttpPut("{id:guid}")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Update(Guid id, UpdateListingBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(
            new UpdateListingRequest(
                id,
                body.CategoryId,
                body.DistrictId,
                body.Title,
                body.Description,
                body.PriceEgp,
                body.IsNegotiable,
                body.Condition,
                body.DefectDescription,
                body.HasDelivery,
                body.AttributesJson,
                body.Photos),
            ct));

    [HttpPost("{id:guid}/mark-sold")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> MarkSold(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new MarkListingSoldRequest(id), ct));

    [HttpPost("{id:guid}/resubmit")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Resubmit(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ResubmitListingRequest(id), ct));

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new DeleteListingRequest(id), ct));

    [HttpPost("media")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [RequestSizeLimit(52_428_800)]
    [RequestFormLimits(MultipartBodyLengthLimit = 52_428_800)]
    [ProducesResponseType<ApiResponse<UploadListingMediaResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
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
