using Microsoft.Extensions.Logging.Abstractions;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Listings;
using Jadded.Persistence;
using Jadded.Persistence.Context;
using Jadded.Tests.Unit.Subscriptions;

namespace Jadded.Tests.Unit.Discovery;

internal static class DetailHandlers
{
    public const string Browser = "Mozilla/5.0 (Linux; Android 15) Mobile Safari/537.36";

    public static GetPublicListingHandler Create(
        ApplicationDBContext db,
        ICurrentUser user,
        TimeProvider clock,
        string? userAgent = Browser) =>
        new(
            db,
            user,
            new EfPersistenceOperations(db),
            SubscriptionTestKit.PaidSettings(),
            clock,
            new ListingViewRecorder(db, clock),
            new UserAgentHeaders(userAgent),
            NullLogger<GetPublicListingHandler>.Instance);

    private sealed class UserAgentHeaders(string? userAgent) : IRequestHeaderAccessor
    {
        public string? GetHeader(string headerName) =>
            headerName.Equals("User-Agent", StringComparison.OrdinalIgnoreCase) ? userAgent : null;

        public void SetResponseHeader(string headerName, string value)
        {
        }
    }
}
