using FluentValidation;
using MediatR;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Auth;

public sealed record AppleOAuthLoginRequest(
    string IdToken,
    string? FullName = null,
    SignupAttribution? Attribution = null,
    string? AcceptedTermsVersion = null) : IRequest<Response<SocialAuthResponse>>, ITransactionalRequest;

public sealed class AppleOAuthLoginRequestValidator : AbstractValidator<AppleOAuthLoginRequest>
{
    public AppleOAuthLoginRequestValidator()
    {
        RuleFor(x => x.IdToken)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("IdToken is required.")
            .MaximumLength(8192).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.FullName)
            .MaximumLength(160).WithErrorCode(ApiErrorCodes.ValidationError)
            .When(x => x.FullName is not null);
    }
}

public sealed class AppleOAuthLoginHandler(SocialLoginService socialLoginService)
    : IRequestHandler<AppleOAuthLoginRequest, Response<SocialAuthResponse>>
{
    public Task<Response<SocialAuthResponse>> Handle(AppleOAuthLoginRequest request, CancellationToken cancellationToken) =>
        socialLoginService.LoginWithAppleAsync(request.IdToken, request.FullName, request.Attribution, request.AcceptedTermsVersion, cancellationToken);
}
