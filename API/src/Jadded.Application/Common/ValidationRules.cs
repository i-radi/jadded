using FluentValidation;
using Jadded.Domain.Commons;

namespace Jadded.Application.Common;

/// <summary>Shared FluentValidation rules used across vertical-slice request validators.</summary>
public static class ValidationRules
{
    public const int MaxFilePathLength = 300;

    public static IRuleBuilderOptions<T, string?> RequiredText<T>(
        this IRuleBuilder<T, string?> rule,
        string field,
        int maxLength,
        string errorCode = "REQUIRED") =>
        rule.NotEmpty()
            .WithErrorCode(errorCode)
            .WithMessage($"{field} is required")
            .Must(v => v is null || v.Trim().Length <= maxLength)
            .WithErrorCode("TOO_LONG")
            .WithMessage($"{field} must be at most {maxLength} characters");

    public static IRuleBuilderOptions<T, string?> OptionalText<T>(
        this IRuleBuilder<T, string?> rule,
        string field,
        int maxLength) =>
        rule.Must(v => v is null || v.Trim().Length <= maxLength)
            .WithErrorCode("TOO_LONG")
            .WithMessage($"{field} must be at most {maxLength} characters");

    public const int PasswordMinLength = 8;
    public const int PasswordMaxLength = 128;

    /// <summary>The one password rule (register, reset, change): 8-128 characters with an uppercase Latin letter and a digit.</summary>
    public static IRuleBuilderOptions<T, string> StrongPassword<T>(this IRuleBuilder<T, string> rule) =>
        rule.NotEmpty()
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Password is required.")
            .MinimumLength(PasswordMinLength)
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage($"Password must be at least {PasswordMinLength} characters.")
            .MaximumLength(PasswordMaxLength)
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage($"Password must be at most {PasswordMaxLength} characters.")
            .Must(v => v is not null && v.Any(char.IsAsciiLetterUpper))
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Password must contain at least one uppercase letter.")
            .Must(v => v is not null && v.Any(char.IsAsciiDigit))
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Password must contain at least one digit.");

    public static IRuleBuilderOptions<T, string?> ValidCode<T>(
        this IRuleBuilder<T, string?> rule,
        int minLength = 2,
        int maxLength = 64) =>
        rule.NotEmpty()
            .WithErrorCode("CODE_REQUIRED")
            .WithMessage("Code is required")
            .Must(v => v is not null && v.Trim().Length >= minLength && v.Trim().Length <= maxLength)
            .WithErrorCode("INVALID_CODE_LENGTH")
            .WithMessage($"Code must be between {minLength} and {maxLength} characters")
            .Must(v => v is not null && v.Trim().All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_'))
            .WithErrorCode("INVALID_CODE_FORMAT")
            .WithMessage("Code may contain only ASCII letters, digits, '-' and '_'");

    public static IRuleBuilderOptions<T, string?> AllowedValue<T>(
        this IRuleBuilder<T, string?> rule,
        IReadOnlyList<string> allowed,
        string field,
        string errorCode) =>
        rule.Must(v => v is not null && allowed.Contains(v.Trim().ToLowerInvariant()))
            .WithErrorCode(errorCode)
            .WithMessage($"{field} must be one of: {string.Join(", ", allowed)}");

    public static bool IsSafePath(string? path, int maxLength = MaxFilePathLength) =>
        !string.IsNullOrWhiteSpace(path)
        && path.Length <= maxLength
        && !path.Contains("..", StringComparison.Ordinal);

    public static bool IsOwnUploadPath(Guid ownerId, string? path, int maxLength = MaxFilePathLength) =>
        IsSafePath(path, maxLength)
        && path!.StartsWith($"{ownerId}/", StringComparison.Ordinal);

    public static void Fail<T>(this ValidationContext<T> ctx, string property, string message, string errorCode) =>
        ctx.AddFailure(new FluentValidation.Results.ValidationFailure(property, message) { ErrorCode = errorCode });
}
