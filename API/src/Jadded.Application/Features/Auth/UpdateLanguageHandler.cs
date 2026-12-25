using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public sealed record UpdateLanguageRequest(string Language) : IRequest<Response<AuthUserDto>>, ITransactionalRequest;

public sealed class UpdateLanguageRequestValidator : AbstractValidator<UpdateLanguageRequest>
{
    public UpdateLanguageRequestValidator()
    {
        RuleFor(x => x.Language)
            .Must(language => language is not null && UserLanguages.All.Contains(language))
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Language must be 'ar' or 'en'.");
    }
}

public sealed class UpdateLanguageHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateLanguageRequest, Response<AuthUserDto>>
{
    public async Task<Response<AuthUserDto>> Handle(UpdateLanguageRequest request, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == currentUser.Id, cancellationToken);
        if (user is null)
        {
            return NotFound<AuthUserDto>("User not found.", ApiErrorCodes.UserNotFound);
        }

        if (user.IsBanned)
        {
            return Forbidden<AuthUserDto>("This account has been banned.", ApiErrorCodes.UserBanned);
        }

        user.PreferredLanguage = request.Language;
        user.UpdatedAt = timeProvider.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(cancellationToken);

        return Success(await AuthMapper.ToDtoAsync(db, user, cancellationToken));
    }
}
