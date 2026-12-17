using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Behaviors;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Commons;
using RadiBoilerplate.Domain.Products;

namespace RadiBoilerplate.Application.Features.Products;

public sealed record CreateProductRequest(
    string Sku,
    string Name,
    string? Description,
    string Category,
    decimal Price,
    string? Currency = "USD",
    decimal Rating = 0,
    int ReviewCount = 0,
    bool InStock = true,
    string? Badge = null)
    : IRequest<Response<ProductDetailResponse>>, IIdempotentRequest, ITransactionalRequest
{
    public bool IsIdempotencyKeyRequired => true;
    public string GetLockKey(ICurrentUser currentUser) => LockKeys.ProductSku(Sku);
}

public sealed class CreateProductRequestValidator : AbstractValidator<CreateProductRequest>
{
    public CreateProductRequestValidator()
    {
        RuleFor(x => x.Sku).ValidCode();
        RuleFor(x => x.Name).RequiredText("Name", 160, "PRODUCT_NAME_REQUIRED");
        RuleFor(x => x.Description).OptionalText("Description", 1000);
        RuleFor(x => x.Category)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError)
            .Must(c => ProductCategories.All.Contains(c.Trim(), StringComparer.OrdinalIgnoreCase))
            .WithErrorCode(ApiErrorCodes.ValidationError)
            .WithMessage($"Category must be one of: {string.Join(", ", ProductCategories.All)}.");
        RuleFor(x => x.Price)
            .GreaterThanOrEqualTo(0).WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Price must be >= 0.");
        RuleFor(x => x.Rating)
            .InclusiveBetween(0, 5).WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Rating must be between 0 and 5.");
        RuleFor(x => x.ReviewCount)
            .GreaterThanOrEqualTo(0).WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("ReviewCount must be >= 0.");
        RuleFor(x => x.Badge).OptionalText("Badge", 40);
    }
}

public sealed class CreateProductHandler(
    IApplicationDBContext db,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<CreateProductRequest, Response<ProductDetailResponse>>
{
    public async Task<Response<ProductDetailResponse>> Handle(CreateProductRequest request, CancellationToken cancellationToken)
    {
        var normalizedSku = request.Sku.Trim().ToUpperInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var exists = await db.Products
            .AsNoTracking()
            .AnyAsync(x => x.Sku.ToLower() == normalizedSku.ToLowerInvariant(), cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (exists)
        {
            return Conflict<ProductDetailResponse>(
                "A product with this SKU already exists.",
                ApiErrorCodes.ProductDuplicateSku);
        }

        var canonicalCategory = ProductCategories.All
            .First(c => string.Equals(c, request.Category.Trim(), StringComparison.OrdinalIgnoreCase));

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Sku = normalizedSku,
            Name = request.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? string.Empty : request.Description.Trim(),
            Category = canonicalCategory,
            Price = request.Price,
            Currency = string.IsNullOrWhiteSpace(request.Currency) ? "USD" : request.Currency.Trim().ToUpperInvariant(),
            Rating = request.Rating,
            ReviewCount = request.ReviewCount,
            InStock = request.InStock,
            Badge = string.IsNullOrWhiteSpace(request.Badge) ? null : request.Badge.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
        };

        db.Products.Add(product);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return Conflict<ProductDetailResponse>(
                "A product with this SKU already exists.",
                ApiErrorCodes.ProductDuplicateSku);
        }

        return Created(new ProductDetailResponse(
            product.Id,
            product.Sku,
            product.Name,
            product.Description,
            product.Category,
            product.Price,
            product.Currency,
            product.Rating,
            product.ReviewCount,
            product.InStock,
            product.Badge,
            product.CreatedAt,
            product.UpdatedAt));
    }
}
