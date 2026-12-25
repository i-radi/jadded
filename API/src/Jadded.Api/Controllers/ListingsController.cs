using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;

namespace Jadded.Api.Controllers;

[Route("api/listings")]
[Authorize]
public sealed class ListingsController : AppControllerBase
{
    /// <summary>Public discovery feed. Results never leave the scope governorate.</summary>
    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<PagedResult<PublicListingSummaryDto>>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> ListPublic(
        [FromQuery] Guid? governorateId = null,
        [FromQuery] Guid? districtId = null,
        [FromQuery] int? radiusKm = null,
        [FromQuery] Guid? categoryId = null,
        [FromQuery] string? condition = null,
        [FromQuery] decimal? minPrice = null,
        [FromQuery] decimal? maxPrice = null,
        [FromQuery] bool individualsOnly = false,
        [FromQuery] string? search = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? sort = null,
        [FromQuery] bool hasVideo = false,
        CancellationToken ct = default) =>
        NewResult(await Mediator.Send(
            new ListPublicListingsRequest(
                governorateId,
                districtId,
                radiusKm,
                categoryId,
                condition,
                minPrice,
                maxPrice,
                individualsOnly,
                search,
                page,
                pageSize,
                sort,
                hasVideo),
            ct));

    /// <summary>Public listing detail. Never returns the seller's phone number; see contact-reveal.</summary>
    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<PublicListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPublic(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetPublicListingRequest(id), ct));

    /// <summary>The sold or expired view of a listing the detail endpoint no longer returns.</summary>
    [HttpGet("{id:guid}/unavailable")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<UnavailableListingDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetUnavailable(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetUnavailableListingRequest(id), ct));

    /// <summary>
    /// Reveals the seller's phone / WhatsApp link. Anonymous-reachable so guests receive
    /// 401 CONTACT_AUTH_REQUIRED from the handler instead of the generic UNAUTHORIZED.
    /// </summary>
    [HttpPost("{id:guid}/contact-reveal")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.ContactRevealPolicy)]
    [ProducesResponseType<ApiResponse<ListingContactDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> RevealContact(Guid id, RevealListingContactBody body, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RevealListingContactRequest(id, body.Channel), ct));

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

    /// <summary>Creates a listing. A <c>videoId</c> that can no longer be used is refused with 422 <c>VIDEO_NOT_FOUND</c>.</summary>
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
                body.Photos,
                body.VideoId),
            ct));

    /// <summary>Edits a listing. A <c>videoId</c> that can no longer be used is refused with 422 <c>VIDEO_NOT_FOUND</c>.</summary>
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
                body.Photos,
                body.VideoId,
                body.ChangesVideo),
            ct));

    [HttpPost("{id:guid}/mark-sold")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> MarkSold(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new MarkListingSoldRequest(id), ct));

    /// <summary>Spends one of the plan's monthly boosts to feature the listing for 7 days.</summary>
    [HttpPost("{id:guid}/boost")]
    [ProducesResponseType<ApiResponse<BoostListingResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Boost(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new BoostListingRequest(id), ct));

    [HttpPost("{id:guid}/resubmit")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Resubmit(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ResubmitListingRequest(id), ct));

    /// <summary>Gives an expired or soon-to-expire listing a fresh period. No re-moderation.</summary>
    [HttpPost("{id:guid}/renew")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Renew(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new RenewListingRequest(id), ct));

    /// <summary>Puts a listing marked as sold in the last 7 days back on the market.</summary>
    [HttpPost("{id:guid}/reactivate")]
    [ProducesResponseType<ApiResponse<ListingDetailDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Reactivate(Guid id, CancellationToken ct) =>
        NewResult(await Mediator.Send(new ReactivateListingRequest(id), ct));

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

    /// <summary>One working-proof video: MP4, MOV or WebM.</summary>
    [HttpPost("media/video")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [VideoUploadGate]
    [RequestSizeLimit(VideoUploadGateAttribute.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = VideoUploadGateAttribute.MaxRequestBytes)]
    [ProducesResponseType<ApiResponse<UploadListingVideoResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status413PayloadTooLarge)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status415UnsupportedMediaType)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> UploadVideo(IFormFile? file, CancellationToken ct)
    {
        await using var stream = file?.OpenReadStream();
        return NewResult(await Mediator.Send(new UploadListingVideoRequest(stream, file?.Length ?? 0), ct));
    }

    /// <summary>A short-lived address to play the listing's video.</summary>
    [HttpGet("{id:guid}/video")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<ListingVideoLinkDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> GetVideo(Guid id, CancellationToken ct)
    {
        Response.Headers.CacheControl = "private, no-store";
        return NewResult(await Mediator.Send(new GetListingVideoRequest(id), ct));
    }

    /// <summary>Where a signed address of the local storage provider points (development).</summary>
    [HttpGet("{id:guid}/video/content")]
    [AllowAnonymous]
    [ApiExplorerSettings(IgnoreApi = true)]
    public async Task<IActionResult> GetVideoContent(
        Guid id,
        [FromQuery] Guid video,
        [FromQuery] long expires,
        [FromQuery] string? signature,
        [FromServices] IApplicationDBContext db,
        [FromServices] IFileStorage fileStorage,
        [FromServices] TimeProvider clock,
        CancellationToken ct)
    {
        var row = LocalVideoLinks.IsValid(video, expires, signature, clock.GetUtcNow())
            ? await db.ListingVideos.AsNoTracking().FirstOrDefaultAsync(v => v.Id == video && v.ListingId == id && v.RemovedAt == null, ct)
            : null;
        var stream = row is null ? null : await fileStorage.OpenReadAsync(row.StorageKey, ct);
        if (stream is null)
        {
            return NotFound(ApiErrorResponse.Create(
                ApiErrorCodes.ListingNotFound,
                "Video not found.",
                requestId: HttpContext.TraceIdentifier));
        }

        Response.Headers.CacheControl = "private, no-store";
        return File(stream, row!.ContentType, enableRangeProcessing: true);
    }

    [HttpGet("media/{ownerId:regex(^[[a-f0-9]]{{32}}$)}/{fileName:regex(^[[a-f0-9]]{{32}}(_t){{0,1}}\\.(jpg|png|webp)$)}")]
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
