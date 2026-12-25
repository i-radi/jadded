using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;

namespace Jadded.Application.Features.AdminListings;

public sealed record RemoveListingVideoBody(string Reason);

public sealed record RemoveListingVideoRequest(Guid ListingId, string Reason) : IRequest<Response<Unit>>, ITransactionalRequest;

public sealed class RemoveListingVideoRequestValidator : AbstractValidator<RemoveListingVideoRequest>
{
    public RemoveListingVideoRequestValidator()
    {
        RuleFor(x => x.ListingId).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Reason)
            .RequiredText("Reason", 500, "REASON_REQUIRED")
            .MinimumLength(5).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

/// <summary>Removes only the video; the listing keeps its status.</summary>
public sealed class RemoveListingVideoHandler(IApplicationDBContext db, ICurrentUser currentUser, TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RemoveListingVideoRequest, Response<Unit>>
{
    public async Task<Response<Unit>> Handle(RemoveListingVideoRequest request, CancellationToken cancellationToken)
    {
        var video = await ListingVideos.CurrentAsync(db, request.ListingId, cancellationToken);
        if (video is null)
        {
            return NotFound<Unit>("This listing has no video.", ApiErrorCodes.ListingNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var reason = request.Reason.Trim();
        await ListingVideos.RemoveAsync(db, video, reason, now, cancellationToken);

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "LISTING_VIDEO_REMOVED",
            Target = $"listing:{request.ListingId}",
            OldValue = video.Id.ToString(),
            Reason = reason,
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync(cancellationToken);

        return Success(Unit.Value);
    }
}
