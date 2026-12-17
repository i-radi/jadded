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

public sealed record CreateItemRequest(
    string Code,
    string Name,
    string? Description)
    : IRequest<Response<CreateItemResponse>>, IIdempotentRequest, ITransactionalRequest
{
    public bool IsIdempotencyKeyRequired => true;
    public string GetLockKey(ICurrentUser currentUser) => LockKeys.ItemCode(Code);
}

public sealed record CreateItemResponse(
    Guid Id,
    string Code,
    string Name,
    string? Description,
    string Status,
    DateTime CreatedAt);

public sealed class CreateItemRequestValidator : AbstractValidator<CreateItemRequest>
{
    public CreateItemRequestValidator()
    {
        RuleFor(x => x.Code).ValidCode();
        RuleFor(x => x.Name).RequiredText("Name", 160, "NAME_REQUIRED");
        RuleFor(x => x.Description).OptionalText("Description", 1000);
    }
}

public sealed class CreateItemHandler(
    IApplicationDBContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<CreateItemRequest, Response<CreateItemResponse>>
{
    public async Task<Response<CreateItemResponse>> Handle(CreateItemRequest request, CancellationToken cancellationToken)
    {
        var normalizedCode = request.Code.Trim().ToUpperInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var exists = await db.SampleItems
            .AsNoTracking()
            .AnyAsync(x => x.Code.ToLower() == normalizedCode.ToLowerInvariant(), cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (exists)
        {
            return Conflict<CreateItemResponse>(
                "An item with this code already exists.",
                ApiErrorCodes.ItemDuplicateCode);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var item = new SampleItem
        {
            Id = Guid.NewGuid(),
            Code = normalizedCode,
            Name = request.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            Status = SampleItemStatuses.Active,
            OwnerId = currentUser.UserId,
            CreatedAt = now,
            UpdatedAt = now,
        };

        db.SampleItems.Add(item);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return Conflict<CreateItemResponse>(
                "An item with this code already exists.",
                ApiErrorCodes.ItemDuplicateCode);
        }

        return Created(new CreateItemResponse(
            item.Id,
            item.Code,
            item.Name,
            item.Description,
            item.Status,
            item.CreatedAt));
    }
}
