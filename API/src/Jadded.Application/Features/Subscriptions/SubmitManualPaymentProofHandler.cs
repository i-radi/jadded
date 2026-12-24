using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record SubmitManualPaymentProofRequest(
    string? PlanCode,
    string? Method,
    string? ReferenceNumber,
    string? ScreenshotStorageKey)
    : IRequest<Response<ManualPaymentProofResponse>>;

public sealed class SubmitManualPaymentProofHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    PaymentOptionsReader paymentOptions,
    IFileStorage fileStorage,
    IAppSettingsStore settings,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<SubmitManualPaymentProofRequest, Response<ManualPaymentProofResponse>>
{
    public const int MaxReferenceLength = 64;

    public async Task<Response<ManualPaymentProofResponse>> Handle(
        SubmitManualPaymentProofRequest request,
        CancellationToken cancellationToken)
    {
        if (await PaidPlansGuard.RequireEnabledAsync<ManualPaymentProofResponse>(this, settings, cancellationToken) is { } disabled)
        {
            return disabled;
        }

        var method = SubscriptionPaymentMethods.Manual.FirstOrDefault(
            m => string.Equals(m, request.Method?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (method is null)
        {
            return UnprocessableEntity<ManualPaymentProofResponse>(
                "Method must be InstaPay or VodafoneCash.",
                ApiErrorCodes.ValidationError);
        }

        var reference = (request.ReferenceNumber ?? string.Empty).Trim();
        if (reference.Length > MaxReferenceLength)
        {
            return UnprocessableEntity<ManualPaymentProofResponse>(
                $"ReferenceNumber must be at most {MaxReferenceLength} characters.",
                ApiErrorCodes.ValidationError);
        }

        var userId = currentUser.Id;
        if (reference.Length == 0 || !PaymentProofStorage.IsOwnKey(userId, request.ScreenshotStorageKey, out var fileName))
        {
            return UnprocessableEntity<ManualPaymentProofResponse>(
                "The transfer reference number and a screenshot you uploaded are both required.",
                ApiErrorCodes.PaymentProofRequired);
        }

        var (plan, planError) = await SubscriptionPurchaseRules.FindPurchasablePlanAsync<ManualPaymentProofResponse>(
            db,
            this,
            request.PlanCode,
            cancellationToken);
        if (planError is not null || plan is null)
        {
            return planError!;
        }

        var manual = await paymentOptions.GetManualSettingsAsync(cancellationToken);
        if (!manual.Accepts(method))
        {
            return ServiceUnavailable<ManualPaymentProofResponse>(
                $"{method} transfers are not available right now.",
                ApiErrorCodes.ManualPaymentUnavailable);
        }

        if (await db.ManualPaymentProofs.AnyAsync(
                p => p.UserId == userId && p.Status == ManualPaymentProofStatuses.Pending,
                cancellationToken))
        {
            return Conflict<ManualPaymentProofResponse>(
                "You already have a payment proof under review.",
                ApiErrorCodes.PaymentProofAlreadyPending);
        }

        var referenceLower = reference.ToLowerInvariant();
#pragma warning disable CA1304, CA1311, CA1862
        var duplicate = await db.ManualPaymentProofs.AnyAsync(
            p => p.ReferenceNumber.ToLower() == referenceLower
                 && (p.Status == ManualPaymentProofStatuses.Pending || p.Status == ManualPaymentProofStatuses.Approved),
            cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862
        if (duplicate)
        {
            return Conflict<ManualPaymentProofResponse>(
                "This transfer reference number was already submitted.",
                ApiErrorCodes.DuplicatePaymentReference);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        // The amount is always the plan price, fixed here and never taken from the client.
        var subscription = new UserSubscription
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            PlanId = plan.Id,
            Status = SubscriptionStatuses.PendingPayment,
            StartsAt = now,
            EndsAt = now.AddDays(SubscriptionRules.CycleDays),
            PaymentMethod = method,
            AmountEgp = plan.MonthlyPriceEgp,
            CreatedAt = now,
            UpdatedAt = now,
        };

        var storageKey = PaymentProofStorage.KeyFor(userId, fileName);
        var proof = new ManualPaymentProof
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            SubscriptionId = subscription.Id,
            PlanId = plan.Id,
            Method = method,
            AmountEgp = plan.MonthlyPriceEgp,
            ReferenceNumber = reference,
            ScreenshotStorageKey = storageKey,

            // Built from the verified key, so a client cannot point reviewers at an arbitrary URL.
            ScreenshotUrl = fileStorage.GetPublicUrl(storageKey) ?? PaymentProofStorage.FallbackUrl(userId, fileName),
            Status = ManualPaymentProofStatuses.Pending,
            CreatedAt = now,
            UpdatedAt = now,
        };

        db.UserSubscriptions.Add(subscription);
        db.ManualPaymentProofs.Add(proof);
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = userId,
            Action = "PAYMENT_PROOF_SUBMITTED",
            Target = $"payment-proof:{proof.Id}",
            NewValue = $"{proof.Status}|plan={plan.Code}|method={method}|amount={proof.AmountEgp}",
            CreatedAt = now,
            UpdatedAt = now,
        });

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            // Two submissions of the same reference raced; the unique index let one through.
            return Conflict<ManualPaymentProofResponse>(
                "This transfer reference number was already submitted.",
                ApiErrorCodes.DuplicatePaymentReference);
        }

        return Created(new ManualPaymentProofResponse(proof.Id, subscription.Id, proof.Status, proof.AmountEgp));
    }
}
