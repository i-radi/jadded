using MediatR;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Behaviors;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Commons;

namespace RadiBoilerplate.Application.Features.Products;

public sealed record DeleteProductRequest(Guid Id) : IRequest<Response<MediatR.Unit>>, ITransactionalRequest;

public sealed class DeleteProductHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<DeleteProductRequest, Response<MediatR.Unit>>
{
    public async Task<Response<MediatR.Unit>> Handle(DeleteProductRequest request, CancellationToken cancellationToken)
    {
        var product = await db.Products.FirstOrDefaultAsync(x => x.Id == request.Id, cancellationToken);
        if (product is null)
        {
            return NotFound<MediatR.Unit>("Product not found.", ApiErrorCodes.ProductNotFound);
        }

        db.Products.Remove(product);
        await db.SaveChangesAsync(cancellationToken);

        return NoContent();
    }
}
