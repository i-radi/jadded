using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Logging;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

internal static class TermsAcceptance
{
    public const string AuditAction = "TERMS_ACCEPTED";
    public const string RequiredMessage = "Accept the terms of use and privacy policy to continue.";
    public const string OutdatedMessage = "The terms of use were updated. Reload and accept the current version.";

    /// <summary>Records acceptance of the current version; the history lives in the audit log. The caller saves.</summary>
    public static void Record(IApplicationDBContext db, User user, DateTime now)
    {
        user.TermsAcceptedVersion = LegalDocuments.CurrentVersion;
        user.TermsAcceptedAt = now;
        user.UpdatedAt = now;
        db.AuditLogs.Add(new AuditLogRecord
        {
            Id = Guid.NewGuid(),
            ActorId = user.Id,
            Action = AuditAction,
            Target = $"user:{user.Id}",
            NewValue = LegalDocuments.CurrentVersion,
            CreatedAt = now,
            UpdatedAt = now,
        });
    }
}
