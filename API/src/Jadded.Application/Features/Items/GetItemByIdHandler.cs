using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Items;

public sealed record GetItemByIdRequest(Guid Id) : IRequest<Response<ItemDetailResponse>>;

public sealed record ItemDetailResponse(
    Guid Id,
    string Code,
    string Name,
    string? Description,
    string Status,
    Guid? OwnerId,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed class GetItemByIdRequestValidator : AbstractValidator<GetItemByIdRequest>
{
    public GetItemByIdRequestValidator()
    {
        RuleFor(x => x.Id)
            .NotEmpty()
            .WithErrorCode("ID_REQUIRED")
            .WithMessage("Item id is required");
    }
}

public sealed class GetItemByIdHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<GetItemByIdRequest, Response<ItemDetailResponse>>
{
    public async Task<Response<ItemDetailResponse>> Handle(GetItemByIdRequest request, CancellationToken cancellationToken)
    {
        var item = await db.SampleItems
            .AsNoTracking()
            .Where(x => x.Id == request.Id)
            .Select(x => new ItemDetailResponse(
                x.Id,
                x.Code,
                x.Name,
                x.Description,
                x.Status,
                x.OwnerId,
                x.CreatedAt,
                x.UpdatedAt))
            .FirstOrDefaultAsync(cancellationToken);

        if (item is null)
        {
            return NotFound<ItemDetailResponse>("Item not found.", ApiErrorCodes.ItemNotFound);
        }

        return Success(item);
    }
}
