using System.Text.RegularExpressions;
using MediatR;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Application.Files;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Subscriptions;

public sealed record UploadPaymentProofScreenshotRequest(Stream? Content, long Length)
    : IRequest<Response<PaymentProofScreenshotResponse>>;

public static partial class PaymentProofStorage
{
    public const string Prefix = "payment-proofs";

    public static string OwnerFolder(Guid userId) => userId.ToString("N");

    public static string KeyFor(Guid userId, string fileName) => $"{Prefix}/{OwnerFolder(userId)}/{fileName}";

    private const string ApiRoute = "/api/subscriptions/manual-proof/screenshot/";

    /// <summary>The only address of a proof: an authenticated API route, never a storage URL.</summary>
    public static string ApiUrl(Guid userId, string fileName) => $"{ApiRoute}{OwnerFolder(userId)}/{fileName}";

    public static string ApiUrlForKey(string storageKey) =>
        storageKey.StartsWith($"{Prefix}/", StringComparison.Ordinal)
            ? ApiRoute + storageKey[(Prefix.Length + 1)..]
            : string.Empty;

    /// <summary>True only for a key this user could have received from the screenshot upload endpoint.</summary>
    public static bool IsOwnKey(Guid userId, string? storageKey, out string fileName)
    {
        fileName = string.Empty;
        var prefix = $"{Prefix}/{OwnerFolder(userId)}/";
        if (string.IsNullOrWhiteSpace(storageKey) || !storageKey.StartsWith(prefix, StringComparison.Ordinal))
        {
            return false;
        }

        var name = storageKey[prefix.Length..];
        if (!FileNameRegex().IsMatch(name))
        {
            return false;
        }

        fileName = name;
        return true;
    }

    [GeneratedRegex(@"^[a-f0-9]{32}\.(jpg|png|webp)$", RegexOptions.CultureInvariant)]
    private static partial Regex FileNameRegex();
}

public sealed class UploadPaymentProofScreenshotHandler(
    IFileStorage fileStorage,
    ICurrentUser currentUser,
    IAppSettingsStore settings)
    : ResponseHandler, IRequestHandler<UploadPaymentProofScreenshotRequest, Response<PaymentProofScreenshotResponse>>
{
    public async Task<Response<PaymentProofScreenshotResponse>> Handle(
        UploadPaymentProofScreenshotRequest request,
        CancellationToken cancellationToken)
    {
        if (await PaidPlansGuard.RequireEnabledAsync<PaymentProofScreenshotResponse>(this, settings, cancellationToken) is { } disabled)
        {
            return disabled;
        }

        if (request.Content is null || request.Length <= 0)
        {
            return UnprocessableEntity<PaymentProofScreenshotResponse>(
                "A screenshot of the transfer is required.",
                ApiErrorCodes.PaymentProofRequired);
        }

        if (request.Length > UploadListingMediaHandler.MaxFileSizeBytes)
        {
            return UnprocessableEntity<PaymentProofScreenshotResponse>(
                "The screenshot must be at most 5 MB.",
                ApiErrorCodes.FileTooLarge);
        }

        await using var buffered = new MemoryStream();
        await request.Content.CopyToAsync(buffered, cancellationToken);
        buffered.Position = 0;

        var header = new byte[12];
        var read = await UploadListingMediaHandler.ReadHeaderBytesAsync(buffered, header, cancellationToken);
        buffered.Position = 0;

        var detected = UploadListingMediaHandler.DetectImageType(header.AsSpan(0, read));
        if (detected is null)
        {
            return UnprocessableEntity<PaymentProofScreenshotResponse>(
                "Only JPEG, PNG, and WebP images are supported.",
                ApiErrorCodes.InvalidFileType);
        }

        var (contentType, extension) = detected.Value;
        var fileName = $"{Guid.NewGuid():N}.{extension}";
        var storageKey = PaymentProofStorage.KeyFor(currentUser.Id, fileName);

        try
        {
            await fileStorage.SaveAsync(storageKey, buffered, contentType, cancellationToken);
        }
        catch (PrivateStorageUnconfiguredException)
        {
            return ServiceUnavailable<PaymentProofScreenshotResponse>(
                "Screenshot upload is temporarily unavailable.",
                ApiErrorCodes.PrivateStorageUnconfigured);
        }

        return Created(new PaymentProofScreenshotResponse(storageKey, PaymentProofStorage.ApiUrl(currentUser.Id, fileName)));
    }
}
