using FluentValidation;
using MediatR;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Auth;

public sealed record GoogleOAuthLoginRequest(
    string IdToken,
    SignupAttribution? Attribution = null,
    string? AcceptedTermsVersion = null) : IRequest<Response<SocialAuthResponse>>, ITransactionalRequest;

public sealed class GoogleOAuthLoginRequestValidator : AbstractValidator<GoogleOAuthLoginRequest>
{
    public GoogleOAuthLoginRequestValidator()
    {
        RuleFor(x => x.IdToken)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("IdToken is required.")
            .MaximumLength(8192).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class GoogleOAuthLoginHandler(SocialLoginService socialLoginService)
    : IRequestHandler<GoogleOAuthLoginRequest, Response<SocialAuthResponse>>
{
    public Task<Response<SocialAuthResponse>> Handle(GoogleOAuthLoginRequest request, CancellationToken cancellationToken) =>
        socialLoginService.LoginWithGoogleAsync(request.IdToken, request.Attribution, request.AcceptedTermsVersion, cancellationToken);
}
