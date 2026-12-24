using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Subscriptions;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.AdminPayments;

public sealed record RejectManualPaymentProofRequest(Guid ProofId, string? Reason)
    : IRequest<Response<AdminManualPaymentProofDto>>, ITransactionalRequest;

public sealed class RejectManualPaymentProofHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISubscriptionNotificationDispatcher notifier,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RejectManualPaymentProofRequest, Response<AdminManualPaymentProofDto>>
{
    public async Task<Response<AdminManualPaymentProofDto>> Handle(
        RejectManualPaymentProofRequest request,
        CancellationToken cancellationToken)
    {
        var reason = AdminPaymentText.TrimNote(request.Reason);
        if (reason is null)
        {
            return UnprocessableEntity<AdminManualPaymentProofDto>(
                "A rejection reason is required; the seller sees it.",
                ApiErrorCodes.ValidationError);
        }

        var proof = await db.ManualPaymentProofs.FirstOrDefaultAsync(p => p.Id == request.ProofId, cancellationToken);
        if (proof is null)
        {
            return NotFound<AdminManualPaymentProofDto>("Payment proof not found.", ApiErrorCodes.PaymentProofNotFound);
        }

        if (!string.Equals(proof.Status, ManualPaymentProofStatuses.Pending, StringComparison.Ordinal))
        {
            return Conflict<AdminManualPaymentProofDto>(
                $"This payment proof is already {proof.Status}.",
                ApiErrorCodes.PaymentProofNotPending);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        proof.Status = ManualPaymentProofStatuses.Rejected;
        proof.AdminNote = reason;
        proof.ReviewedByAdminId = currentUser.Id;
        proof.ReviewedAt = now;
        proof.UpdatedAt = now;

        var subscription = await db.UserSubscriptions.FirstOrDefaultAsync(s => s.Id == proof.SubscriptionId, cancellationToken);
        if (subscription is not null && subscription.Status == SubscriptionStatuses.PendingPayment)
        {
            subscription.Status = SubscriptionStatuses.Cancelled;
            subscription.UpdatedAt = now;
        }

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "PAYMENT_PROOF_REJECTED",
            Target = $"payment-proof:{proof.Id}",
            OldValue = ManualPaymentProofStatuses.Pending,
            NewValue = $"{ManualPaymentProofStatuses.Rejected}|subscription={proof.SubscriptionId}",
            Reason = reason,
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyPaymentProofRejectedAsync(proof.UserId, proof.SubscriptionId, reason, cancellationToken);

        var dto = await ListManualPaymentProofsPagedHandler
            .BuildPageQuery(
                db,
                db.ManualPaymentProofs.AsNoTracking().Where(p => p.Id == proof.Id),
                new ListManualPaymentProofsPagedRequest(1, 1, null, null))
            .FirstAsync(cancellationToken);
        return Success(dto);
    }
}
