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

public sealed record ApproveManualPaymentProofRequest(Guid ProofId, string? Note)
    : IRequest<Response<AdminManualPaymentProofDto>>, ITransactionalRequest;

public sealed class ApproveManualPaymentProofHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ISubscriptionActivator activator,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<ApproveManualPaymentProofRequest, Response<AdminManualPaymentProofDto>>
{
    public async Task<Response<AdminManualPaymentProofDto>> Handle(
        ApproveManualPaymentProofRequest request,
        CancellationToken cancellationToken)
    {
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
        var note = AdminPaymentText.TrimNote(request.Note);

        proof.Status = ManualPaymentProofStatuses.Approved;
        proof.AdminNote = note;
        proof.ReviewedByAdminId = currentUser.Id;
        proof.ReviewedAt = now;
        proof.UpdatedAt = now;

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = currentUser.Id,
            Action = "PAYMENT_PROOF_APPROVED",
            Target = $"payment-proof:{proof.Id}",
            OldValue = ManualPaymentProofStatuses.Pending,
            NewValue = $"{ManualPaymentProofStatuses.Approved}|subscription={proof.SubscriptionId}|amount={proof.AmountEgp}",
            Reason = note,
            CreatedAt = now,
            UpdatedAt = now,
        });

        // Saves the review together with the activation and notifies the seller.
        await activator.ActivateAsync(proof.SubscriptionId, null, currentUser.Id, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        var dto = await ListManualPaymentProofsPagedHandler
            .BuildPageQuery(
                db,
                db.ManualPaymentProofs.AsNoTracking().Where(p => p.Id == proof.Id),
                new ListManualPaymentProofsPagedRequest(1, 1, null, null))
            .FirstAsync(cancellationToken);
        return Success(dto);
    }
}

internal static class AdminPaymentText
{
    public const int MaxNoteLength = 1000;

    public static string? TrimNote(string? note)
    {
        if (string.IsNullOrWhiteSpace(note))
        {
            return null;
        }

        var trimmed = note.Trim();
        return trimmed.Length > MaxNoteLength ? trimmed[..MaxNoteLength] : trimmed;
    }
}
