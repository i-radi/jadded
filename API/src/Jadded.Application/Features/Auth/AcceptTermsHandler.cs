using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Config;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Auth;

public sealed record AcceptTermsRequest(string? Version = null) : IRequest<Response<AuthUserDto>>, ITransactionalRequest;

public sealed class AcceptTermsHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<AcceptTermsRequest, Response<AuthUserDto>>
{
    public async Task<Response<AuthUserDto>> Handle(AcceptTermsRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Version))
        {
            return UnprocessableEntity<AuthUserDto>(TermsAcceptance.RequiredMessage, ApiErrorCodes.TermsAcceptanceRequired);
        }

        if (request.Version != LegalDocuments.CurrentVersion)
        {
            return Conflict<AuthUserDto>(TermsAcceptance.OutdatedMessage, ApiErrorCodes.TermsVersionOutdated);
        }

        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return Unauthorized<AuthUserDto>("User session is no longer valid.");
        }

        // Repeating the call keeps the first acceptance time and writes no second history row.
        if (user.TermsAcceptedVersion != LegalDocuments.CurrentVersion)
        {
            TermsAcceptance.Record(db, user, timeProvider.GetUtcNow().UtcDateTime);
            await db.SaveChangesAsync(cancellationToken);
        }

        return Success(await AuthMapper.ToDtoAsync(db, user, cancellationToken));
    }
}
