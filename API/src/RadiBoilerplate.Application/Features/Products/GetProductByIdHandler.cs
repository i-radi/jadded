using MediatR;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Application.Features.Products;

public sealed record GetProductByIdRequest(Guid Id) : IRequest<Response<ProductDetailResponse>>;

public sealed class GetProductByIdHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<GetProductByIdRequest, Response<ProductDetailResponse>>
{
    public async Task<Response<ProductDetailResponse>> Handle(GetProductByIdRequest request, CancellationToken cancellationToken)
    {
        var product = await db.Products
            .AsNoTracking()
            .Where(x => x.Id == request.Id)
            .Select(x => new ProductDetailResponse(
                x.Id,
                x.Sku,
                x.Name,
                x.Description,
                x.Category,
                x.Price,
                x.Currency,
                x.Rating,
                x.ReviewCount,
                x.InStock,
                x.Badge,
                x.CreatedAt,
                x.UpdatedAt))
            .FirstOrDefaultAsync(cancellationToken);

        return product is null
            ? NotFound<ProductDetailResponse>("Product not found.", ApiErrorCodes.ProductNotFound)
            : Success(product);
    }
}
