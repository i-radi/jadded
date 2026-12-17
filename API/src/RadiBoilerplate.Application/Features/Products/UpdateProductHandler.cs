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

public sealed record UpdateProductRequest(
    Guid Id,
    string Name,
    string? Description,
    string Category,
    decimal Price,
    string? Currency = "USD",
    decimal Rating = 0,
    int ReviewCount = 0,
    bool InStock = true,
    string? Badge = null)
    : IRequest<Response<ProductDetailResponse>>, ITransactionalRequest;

public sealed class UpdateProductRequestValidator : AbstractValidator<UpdateProductRequest>
{
    public UpdateProductRequestValidator()
    {
        RuleFor(x => x.Id).NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError);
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

public sealed class UpdateProductHandler(
    IApplicationDBContext db,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateProductRequest, Response<ProductDetailResponse>>
{
    public async Task<Response<ProductDetailResponse>> Handle(UpdateProductRequest request, CancellationToken cancellationToken)
    {
        var product = await db.Products.FirstOrDefaultAsync(x => x.Id == request.Id, cancellationToken);
        if (product is null)
        {
            return NotFound<ProductDetailResponse>("Product not found.", ApiErrorCodes.ProductNotFound);
        }

        var canonicalCategory = ProductCategories.All
            .First(c => string.Equals(c, request.Category.Trim(), StringComparison.OrdinalIgnoreCase));

        product.Name = request.Name.Trim();
        product.Description = string.IsNullOrWhiteSpace(request.Description) ? string.Empty : request.Description.Trim();
        product.Category = canonicalCategory;
        product.Price = request.Price;
        product.Currency = string.IsNullOrWhiteSpace(request.Currency) ? "USD" : request.Currency.Trim().ToUpperInvariant();
        product.Rating = request.Rating;
        product.ReviewCount = request.ReviewCount;
        product.InStock = request.InStock;
        product.Badge = string.IsNullOrWhiteSpace(request.Badge) ? null : request.Badge.Trim();
        product.UpdatedAt = timeProvider.GetUtcNow().UtcDateTime;

        await db.SaveChangesAsync(cancellationToken);

        return Success(new ProductDetailResponse(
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
