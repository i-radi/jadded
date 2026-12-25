namespace Jadded.Application.Common.Interfaces;

/// <summary>One counted view per visitor per listing per 24 hours (STORY-061, R66).</summary>
public interface IListingViewRecorder
{
    /// <summary>
    /// Marks the view and says whether it should be counted. Nothing identifying the visitor is stored:
    /// only a hash of the account id, or of the day's salt with the address and user agent.
    /// </summary>
    Task<bool> TryMarkAsync(
        Guid listingId,
        Guid? userId,
        string? ipAddress,
        string userAgent,
        CancellationToken cancellationToken);
}
