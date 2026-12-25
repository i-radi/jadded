using System.Text.Json;
using System.Text.RegularExpressions;
using FluentValidation;
using Jadded.Application.Common;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.AdminCategories;

public sealed record AdminCategorySummaryDto(
    Guid Id,
    Guid? ParentId,
    string? ParentNameAr,
    string? ParentNameEn,
    bool IsParent,
    string NameAr,
    string NameEn,
    string Slug,
    string? Icon,
    string AttributeSchemaJson,
    decimal MinAllowedPriceEgp,
    decimal AutoApproveMaxPriceEgp,
    bool ForceAdminReview,
    bool IsActive,
    int DisplayOrder,
    int ChildCount,
    bool AllowsVideo = false);

public sealed record CreateCategoryBody(
    Guid? ParentId,
    string NameAr,
    string NameEn,
    string Slug,
    string? Icon,
    string AttributeSchemaJson,
    decimal MinAllowedPriceEgp,
    decimal AutoApproveMaxPriceEgp,
    bool ForceAdminReview,
    bool? IsActive = null,
    int DisplayOrder = 100,
    bool? AllowsVideo = null);

public sealed record UpdateCategoryBody(
    Guid? ParentId,
    string NameAr,
    string NameEn,
    string Slug,
    string? Icon,
    string AttributeSchemaJson,
    decimal MinAllowedPriceEgp,
    decimal AutoApproveMaxPriceEgp,
    bool ForceAdminReview,
    bool? IsActive = null,
    int DisplayOrder = 100,
    bool? AllowsVideo = null);

public sealed record ToggleCategoryStatusBody(bool IsActive);

internal sealed class AdminCategoryQueryRow
{
    public Guid Id { get; init; }
    public Guid? ParentId { get; init; }
    public string? ParentNameAr { get; init; }
    public string? ParentNameEn { get; init; }
    public bool IsParent { get; init; }
    public string NameAr { get; init; } = string.Empty;
    public string NameEn { get; init; } = string.Empty;
    public string Slug { get; init; } = string.Empty;
    public string? Icon { get; init; }
    public string AttributeSchemaJson { get; init; } = string.Empty;
    public decimal MinAllowedPriceEgp { get; init; }
    public decimal AutoApproveMaxPriceEgp { get; init; }
    public bool ForceAdminReview { get; init; }
    public bool IsActive { get; init; }
    public int DisplayOrder { get; init; }
    public int ChildCount { get; init; }
    public bool AllowsVideo { get; init; }

    public AdminCategorySummaryDto ToDto() =>
        new(
            Id,
            ParentId,
            ParentNameAr,
            ParentNameEn,
            IsParent,
            NameAr,
            NameEn,
            Slug,
            Icon,
            AttributeSchemaJson,
            MinAllowedPriceEgp,
            AutoApproveMaxPriceEgp,
            ForceAdminReview,
            IsActive,
            DisplayOrder,
            ChildCount,
            AllowsVideo);
}

internal static class AdminCategoryDataTableMap
{
    public static readonly DataTableFieldMap<AdminCategoryQueryRow> Instance =
        new DataTableFieldMap<AdminCategoryQueryRow>()
            .AddString("nameAr", x => x.NameAr, searchable: true)
            .AddString("nameEn", x => x.NameEn, searchable: true)
            .AddString("slug", x => x.Slug, searchable: true)
            .AddString("parentNameAr", x => x.ParentNameAr, searchable: true)
            .AddString("parentNameEn", x => x.ParentNameEn, searchable: true)
            .AddBool("isParent", x => x.IsParent)
            .AddDecimal("minAllowedPriceEgp", x => x.MinAllowedPriceEgp)
            .AddDecimal("autoApproveMaxPriceEgp", x => x.AutoApproveMaxPriceEgp)
            .AddBool("forceAdminReview", x => x.ForceAdminReview)
            .AddBool("isActive", x => x.IsActive)
            .AddInt("displayOrder", x => x.DisplayOrder);
}

internal static partial class CategoryValidationHelper
{
    [GeneratedRegex(@"^[a-z0-9]+(?:-[a-z0-9]+)*$", RegexOptions.CultureInvariant)]
    private static partial Regex SlugRegex();

    public static bool IsValidSlug(string? slug) =>
        !string.IsNullOrWhiteSpace(slug) && SlugRegex().IsMatch(slug.Trim());

    public static bool IsValidAttributeSchemaJson(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return true;
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return false;
            }

            if (doc.RootElement.TryGetProperty("fields", out var fields)
                && fields.ValueKind != JsonValueKind.Array)
            {
                return false;
            }

            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    public static void AddCategoryBodyRules<T>(
        AbstractValidator<T> validator,
        System.Linq.Expressions.Expression<Func<T, string>> nameAr,
        System.Linq.Expressions.Expression<Func<T, string>> nameEn,
        System.Linq.Expressions.Expression<Func<T, string>> slug,
        System.Linq.Expressions.Expression<Func<T, string?>> icon,
        System.Linq.Expressions.Expression<Func<T, string>> schemaJson,
        System.Linq.Expressions.Expression<Func<T, decimal>> minPrice,
        System.Linq.Expressions.Expression<Func<T, decimal>> autoApproveMaxPrice)
    {
        validator.RuleFor(nameAr).RequiredText("NameAr", 120);
        validator.RuleFor(nameEn).RequiredText("NameEn", 120);
        validator.RuleFor(slug)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Slug is required.")
            .MaximumLength(120).WithErrorCode(ApiErrorCodes.ValidationError)
            .Must(IsValidSlug).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("Slug must be lowercase kebab-case (e.g. 'large-appliances').");
        validator.RuleFor(icon).MaximumLength(64).WithErrorCode(ApiErrorCodes.ValidationError);
        validator.RuleFor(schemaJson)
            .Must(IsValidAttributeSchemaJson).WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage("AttributeSchemaJson must be a valid JSON object with a 'fields' array.");
        validator.RuleFor(minPrice)
            .GreaterThanOrEqualTo(0).WithErrorCode(ApiErrorCodes.ValidationError);
        validator.RuleFor(autoApproveMaxPrice)
            .GreaterThanOrEqualTo(0).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}
