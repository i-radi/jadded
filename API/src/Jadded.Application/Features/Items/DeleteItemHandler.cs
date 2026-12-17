using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Items;

public sealed record DeleteItemRequest(Guid Id)
    : IRequest<Response<MediatR.Unit>>, IDistributedLockRequest, ITransactionalRequest
{
    public string GetLockKey(ICurrentUser currentUser) => LockKeys.Item(Id);
}

public sealed class DeleteItemRequestValidator : AbstractValidator<DeleteItemRequest>
{
    public DeleteItemRequestValidator()
    {
        RuleFor(x => x.Id)
            .NotEmpty()
            .WithErrorCode("ID_REQUIRED")
            .WithMessage("Item id is required");
    }
}

public sealed class DeleteItemHandler(IApplicationDBContext db)
    : ResponseHandler, IRequestHandler<DeleteItemRequest, Response<MediatR.Unit>>
{
    public async Task<Response<MediatR.Unit>> Handle(DeleteItemRequest request, CancellationToken cancellationToken)
    {
        var item = await db.SampleItems.FirstOrDefaultAsync(x => x.Id == request.Id, cancellationToken);
        if (item is null)
        {
            return NotFound<MediatR.Unit>("Item not found.", ApiErrorCodes.ItemNotFound);
        }

        db.SampleItems.Remove(item);
        await db.SaveChangesAsync(cancellationToken);

        return NoContent();
    }
}
