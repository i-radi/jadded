using FluentValidation;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Application.Common;

/// <summary>Offset pagination parameters for admin/reporting tables that display total counts.</summary>
public interface IPagedRequest
{
    int Page { get; }
    int PageSize { get; }
}

public sealed record PagedResult<T>(
    IReadOnlyList<T> Items,
    int Page,
    int PageSize,
    int Total)
{
    public int TotalCount => Total;
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling((double)Total / PageSize);
}

public static class OffsetPagingValidatorExtensions
{
    public const int DefaultMaxPageSize = 100;

    public static void AddOffsetPagingRules<T>(
        this AbstractValidator<T> validator,
        int maxPageSize = DefaultMaxPageSize) where T : IPagedRequest
    {
        validator.RuleFor(x => x.Page)
            .GreaterThanOrEqualTo(1)
            .WithMessage("Page must be at least 1")
            .WithErrorCode(ApiErrorCodes.ValidationError);

        validator.RuleFor(x => x.PageSize)
            .InclusiveBetween(1, maxPageSize)
            .WithMessage($"PageSize must be between 1 and {maxPageSize}")
            .WithErrorCode(ApiErrorCodes.InvalidLimit);
    }
}
