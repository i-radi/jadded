using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.Auth;
using Jadded.Domain.Commons;

namespace Jadded.Api.Controllers;

[Route("api/auth")]
public sealed class AuthController : AppControllerBase
{
    [HttpPost("register")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<RegisterResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPost("email-otp/verify")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<AuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> VerifyEmailOtp(VerifyEmailOtpRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPost("email-otp/resend")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<ResendEmailOtpResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ResendEmailOtp(ResendEmailOtpRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<AuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    /// <summary>Emails a password reset code. Always answers 200 so it never reveals whether an account exists.</summary>
    [HttpPost("password/forgot")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<ForgotPasswordResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    /// <summary>Sets a new password with the emailed code and signs the account out everywhere.</summary>
    [HttpPost("password/reset")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<ResetPasswordResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    /// <summary>Changes the password, signs out other devices and returns a new token pair for the caller.</summary>
    [HttpPost("password/change")]
    [Authorize]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<AuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPost("oauth/google")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<SocialAuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> GoogleOAuth(GoogleOAuthLoginRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPost("oauth/apple")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<SocialAuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> AppleOAuth(AppleOAuthLoginRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<AuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Refresh(RefreshTokenRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPost("logout")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout(LogoutRequest? request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request ?? new LogoutRequest(null), ct));

    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType<ApiResponse<AuthUserDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Me(CancellationToken ct) =>
        NewResult(await Mediator.Send(new GetCurrentUserRequest(), ct));

    /// <summary>Records that the caller accepted the current terms of use and privacy policy.</summary>
    [HttpPost("terms/accept")]
    [Authorize]
    [ProducesResponseType<ApiResponse<AuthUserDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> AcceptTerms(AcceptTermsRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    [HttpPut("profile")]
    [Authorize]
    [ProducesResponseType<ApiResponse<AuthUserDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateProfile(UpdateProfileRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    /// <summary>Stores the language (<c>ar</c> or <c>en</c>) used for messages sent to the caller.</summary>
    [HttpPut("language")]
    [Authorize]
    [ProducesResponseType<ApiResponse<AuthUserDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UpdateLanguage(UpdateLanguageRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    /// <summary>Sets or replaces the profile photo (multipart field <c>file</c>; JPEG, PNG, or WebP up to 5 MB).</summary>
    [HttpPost("me/avatar")]
    [Authorize]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [RequestSizeLimit(6_291_456)]
    [RequestFormLimits(MultipartBodyLengthLimit = 6_291_456)]
    [ProducesResponseType<ApiResponse<AuthUserDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> UploadAvatar(IFormFile? file, CancellationToken ct)
    {
        if (file is null)
        {
            return NewResult(await Mediator.Send(new UploadUserAvatarRequest(null, 0), ct));
        }

        await using var stream = file.OpenReadStream();
        return NewResult(await Mediator.Send(new UploadUserAvatarRequest(stream, file.Length), ct));
    }

    [HttpDelete("me/avatar")]
    [Authorize]
    [ProducesResponseType<ApiResponse<AuthUserDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteAvatar(CancellationToken ct) =>
        NewResult(await Mediator.Send(new DeleteUserAvatarRequest(), ct));

    /// <summary>
    /// Serves a profile photo when storage has no public URL (local storage). The file name is an
    /// unguessable 128-bit value, the same protection a storage public URL gives.
    /// </summary>
    [HttpGet("avatars/{ownerId:regex(^[[a-f0-9]]{{32}}$)}/{fileName:regex(^[[a-f0-9]]{{32}}\\.(jpg|png|webp)$)}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetAvatar(
        string ownerId,
        string fileName,
        [FromServices] IFileStorage fileStorage,
        CancellationToken ct)
    {
        var stream = await fileStorage.OpenReadAsync(UserAvatarStorage.KeyFor(ownerId, fileName), ct);
        if (stream is null)
        {
            return NotFound(ApiErrorResponse.Create(
                ApiErrorCodes.NotFound,
                "Avatar not found.",
                requestId: HttpContext.TraceIdentifier));
        }

        Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        var contentType = Path.GetExtension(fileName).ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg",
        };

        return File(stream, contentType);
    }

    /// <summary>Sends a 6-digit code to the profile phone on WhatsApp (never SMS).</summary>
    [HttpPost("whatsapp-otp/send")]
    [Authorize]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<SendWhatsappOtpResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> SendWhatsappOtp(CancellationToken ct) =>
        NewResult(await Mediator.Send(new SendWhatsappOtpRequest(), ct));

    [HttpPost("whatsapp-otp/verify")]
    [Authorize]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType<ApiResponse<VerifyWhatsappOtpResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> VerifyWhatsappOtp(VerifyWhatsappOtpRequest request, CancellationToken ct) =>
        NewResult(await Mediator.Send(request, ct));

    /// <summary>
    /// Deletes the account. The body carries the password, or a provider (<c>google</c>/<c>apple</c>) and a
    /// freshly issued ID token.
    /// </summary>
    [HttpDelete("me")]
    [Authorize]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> DeleteMe(
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] DeleteMyAccountRequest? request,
        CancellationToken ct) =>
        NewResult(await Mediator.Send(request ?? new DeleteMyAccountRequest(), ct));
}
