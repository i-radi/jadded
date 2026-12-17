using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Behaviors;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Commons;
using RadiBoilerplate.Domain.Items;

namespace RadiBoilerplate.Application.Features.Items;

public sealed record UpdateItemRequest(
    Guid Id,
    string Name,
    string? Description,
    string Status)
    : IRequest<Response<ItemDetailResponse>>, IDistributedLockRequest, ITransactionalRequest
{
    public string GetLockKey(ICurrentUser currentUser) => LockKeys.Item(Id);
}

public sealed class UpdateItemRequestValidator : AbstractValidator<UpdateItemRequest>
{
    public UpdateItemRequestValidator()
    {
        RuleFor(x => x.Id)
            .NotEmpty()
            .WithErrorCode("ID_REQUIRED")
            .WithMessage("Item id is required");

        RuleFor(x => x.Name).RequiredText("Name", 160, "NAME_REQUIRED");
        RuleFor(x => x.Description).OptionalText("Description", 1000);

        RuleFor(x => x.Status)
            .NotEmpty()
            .WithErrorCode("STATUS_REQUIRED")
            .WithMessage("Status is required")
            .Must(s => s is not null && SampleItemStatuses.All.Contains(s.Trim().ToLowerInvariant()))
            .WithErrorCode("INVALID_STATUS")
            .WithMessage("Status must be active or archived");
    }
}

public sealed class UpdateItemHandler(
    IApplicationDBContext db,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<UpdateItemRequest, Response<ItemDetailResponse>>
{
    public async Task<Response<ItemDetailResponse>> Handle(UpdateItemRequest request, CancellationToken cancellationToken)
    {
        var item = await db.SampleItems.FirstOrDefaultAsync(x => x.Id == request.Id, cancellationToken);
        if (item is null)
        {
            return NotFound<ItemDetailResponse>("Item not found.", ApiErrorCodes.ItemNotFound);
        }

        item.Name = request.Name.Trim();
        item.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        item.Status = request.Status.Trim().ToLowerInvariant();
        item.UpdatedAt = timeProvider.GetUtcNow().UtcDateTime;

        await db.SaveChangesAsync(cancellationToken);

        return Success(new ItemDetailResponse(
            item.Id,
            item.Code,
            item.Name,
            item.Description,
            item.Status,
            item.OwnerId,
            item.CreatedAt,
            item.UpdatedAt));
    }
}
