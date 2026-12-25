namespace Jadded.Application.Features.Config;

/// <summary>The terms of use and privacy policy published by the clients (STORY-058).</summary>
public static class LegalDocuments
{
    /// <summary>
    /// Bump only for material changes: every user whose accepted version differs is asked again.
    /// Must equal <c>LEGAL_VERSION</c> in the web content.
    /// </summary>
    public const string CurrentVersion = "2026-12-25";
}
