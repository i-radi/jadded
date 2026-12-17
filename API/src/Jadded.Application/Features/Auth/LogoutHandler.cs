using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Features.Auth;

public sealed record LogoutRequest(string? RefreshToken) : IRequest<Response<MediatR.Unit>>;

public sealed class LogoutRequestValidator : AbstractValidator<LogoutRequest>
{
    public LogoutRequestValidator()
    {
        RuleFor(x => x.RefreshToken).MaximumLength(512).When(x => !string.IsNullOrWhiteSpace(x.RefreshToken));
    }
}

public sealed class LogoutHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    ITokenService tokenService,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<LogoutRequest, Response<MediatR.Unit>>
{
    public async Task<Response<MediatR.Unit>> Handle(LogoutRequest request, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;

        if (!string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            var tokenHash = tokenService.HashRefreshToken(request.RefreshToken);
            var token = await db.RefreshTokens
                .FirstOrDefaultAsync(x => x.TokenHash == tokenHash && x.RevokedAt == null, cancellationToken);
            if (token is not null)
            {
                token.RevokedAt = now;
                token.UpdatedAt = now;
                await db.SaveChangesAsync(cancellationToken);
            }
        }
        else if (currentUser.SessionId is { } sessionId)
        {
            var token = await db.RefreshTokens
                .FirstOrDefaultAsync(x => x.Id == sessionId && x.RevokedAt == null, cancellationToken);
            if (token is not null)
            {
                token.RevokedAt = now;
                token.UpdatedAt = now;
                await db.SaveChangesAsync(cancellationToken);
            }
        }

        return NoContent();
    }
}
