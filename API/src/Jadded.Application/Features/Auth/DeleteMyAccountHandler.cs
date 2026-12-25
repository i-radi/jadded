using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Integrations;
using Jadded.Domain.Commons;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record DeleteMyAccountRequest(
    string? Password = null,
    string? Provider = null,
    string? IdToken = null,
    string? AppleAuthorizationCode = null) : IRequest<Response<Unit>>, ITransactionalRequest;

public sealed class DeleteMyAccountHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    IPasswordHasherService passwordHasher,
    IExternalIdentityVerifier externalIdentityVerifier,
    IAuthThrottle throttle,
    IPessimisticLockService lockService,
    IPostCommitActions postCommit,
    IAccessTokenStateCheck accessTokenStateCheck,
    IAppleTokenRevoker appleTokens,
    AccountDeletionService deletion,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<DeleteMyAccountRequest, Response<Unit>>
{
    public static readonly TimeSpan MaxReauthTokenAge = TimeSpan.FromMinutes(10);

    public async Task<Response<Unit>> Handle(DeleteMyAccountRequest request, CancellationToken cancellationToken)
    {
        await lockService.AcquireAdvisoryLockAsync(LockKeys.UserSessions(currentUser.Id), cancellationToken);

        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<Unit>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (user.Role == UserRoles.Admin)
        {
            return Forbidden<Unit>("Admin accounts cannot delete themselves.", ApiErrorCodes.AdminSelfDeleteNotAllowed);
        }

        var (refused, proof) = await VerifyIdentityAsync(user, request, cancellationToken);
        if (refused is not null)
        {
            return refused;
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        await deletion.DeleteAsync(user, user.Id, now, cancellationToken);

        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = user.Id,
            Action = "USER_SELF_DELETED",
            Target = $"user:{user.Id}",
            Details = "User confirmed self-service account deletion.",
            CreatedAt = now,
            UpdatedAt = now,
        });

        await db.SaveChangesAsync(cancellationToken);
        var appleCode = request.AppleAuthorizationCode?.Trim();
        var appleClientId = proof?.Provider == ExternalAuthProviders.Apple ? proof.Audience : null;
        await postCommit.RunAfterCommitAsync(async ct =>
        {
            accessTokenStateCheck.InvalidateUser(user.Id);
            if (!string.IsNullOrEmpty(appleCode))
            {
                // Best effort: the account is already gone, whatever Apple answers.
                await appleTokens.RevokeAsync(appleCode, appleClientId, ct);
            }
        });
        return NoContent();
    }

    /// <summary>Null when the caller proved who they are. Never 401: clients would treat that as an expired session.</summary>
    private async Task<(Response<Unit>? Refused, ExternalIdentityClaims? Proof)> VerifyIdentityAsync(
        User user,
        DeleteMyAccountRequest request,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(request.IdToken))
        {
            return await VerifyFreshTokenAsync(user.Id, request.Provider, request.IdToken, cancellationToken);
        }

        if (string.IsNullOrEmpty(request.Password) || string.IsNullOrWhiteSpace(user.PasswordHash))
        {
            return (BadRequest<Unit>("Confirm your password or sign in again to delete the account.", ApiErrorCodes.ReauthRequired), null);
        }

        var subject = user.Id.ToString("N");
        if (await throttle.ReserveAsync(ThrottleScopes.PasswordCheck, subject, null, cancellationToken) is { } wait)
        {
            return (TooManyRequests<Unit>(
                "Too many failed attempts. Please try again later.",
                ApiErrorCodes.TooManyAttempts,
                wait), null);
        }

        if (!passwordHasher.VerifyPassword(request.Password, user.PasswordHash))
        {
            return (BadRequest<Unit>("The current password is incorrect.", ApiErrorCodes.PasswordCurrentInvalid), null);
        }

        await throttle.ResetAsync(ThrottleScopes.PasswordCheck, subject, null, cancellationToken);
        return (null, null);
    }

    private async Task<(Response<Unit>? Refused, ExternalIdentityClaims? Proof)> VerifyFreshTokenAsync(
        Guid userId,
        string? provider,
        string idToken,
        CancellationToken cancellationToken)
    {
        var name = provider?.Trim().ToLowerInvariant();
        var claims = name switch
        {
            ExternalAuthProviders.Google => await externalIdentityVerifier.VerifyGoogleIdTokenAsync(idToken, cancellationToken),
            ExternalAuthProviders.Apple => await externalIdentityVerifier.VerifyAppleIdTokenAsync(idToken, cancellationToken),
            _ => null,
        };

        var now = timeProvider.GetUtcNow();
        if (claims?.IssuedAt is { } issuedAt
            && now - issuedAt <= MaxReauthTokenAge
            && await db.UserExternalLogins.AnyAsync(
                x => x.UserId == userId && x.Provider == name && x.ProviderSubject == claims.Subject,
                cancellationToken))
        {
            return (null, claims);
        }

        return (Forbidden<Unit>("The sign-in could not be confirmed. Please sign in again.", ApiErrorCodes.ReauthFailed), null);
    }
}
