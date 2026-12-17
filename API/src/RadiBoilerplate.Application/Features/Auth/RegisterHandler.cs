using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Behaviors;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Domain.Commons;
using RadiBoilerplate.Domain.Users;

namespace RadiBoilerplate.Application.Features.Auth;

public sealed record RegisterRequest(
    string FullName,
    string Email,
    string Password) : IRequest<Response<AuthResponse>>, ITransactionalRequest;

public sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.FullName).RequiredText("FullName", 160, "FULL_NAME_REQUIRED");
        RuleFor(x => x.Email)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email is required.")
            .EmailAddress().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Email must be valid.")
            .MaximumLength(256).WithErrorCode(ApiErrorCodes.ValidationError);
        RuleFor(x => x.Password)
            .NotEmpty().WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Password is required.")
            .MinimumLength(8).WithErrorCode(ApiErrorCodes.ValidationError).WithMessage("Password must be at least 8 characters.")
            .MaximumLength(128).WithErrorCode(ApiErrorCodes.ValidationError);
    }
}

public sealed class RegisterHandler(
    IApplicationDBContext db,
    IPasswordHasherService passwordHasher,
    ITokenService tokenService,
    TimeProvider timeProvider)
    : ResponseHandler, IRequestHandler<RegisterRequest, Response<AuthResponse>>
{
    public async Task<Response<AuthResponse>> Handle(RegisterRequest request, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

#pragma warning disable CA1304, CA1311, CA1862
        var exists = await db.Users
            .AsNoTracking()
            .AnyAsync(x => x.Email.ToLower() == normalizedEmail, cancellationToken);
#pragma warning restore CA1304, CA1311, CA1862

        if (exists)
        {
            return Conflict<AuthResponse>(
                "An account with this email already exists.",
                ApiErrorCodes.EmailAlreadyExists);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = request.FullName.Trim(),
            Email = normalizedEmail,
            PasswordHash = passwordHasher.HashPassword(request.Password),
            Role = UserRoles.Customer,
            IsActive = true,
            CreatedAt = now,
            UpdatedAt = now,
        };

        var sessionId = Guid.NewGuid();
        var tokens = tokenService.GenerateTokenPair(user, sessionId);

        var refreshEntity = new RefreshToken
        {
            Id = sessionId,
            UserId = user.Id,
            TokenHash = tokens.RefreshTokenHash,
            ExpiresAt = tokens.RefreshExpiresAt,
            CreatedAt = now,
            UpdatedAt = now,
        };

        db.Users.Add(user);
        db.RefreshTokens.Add(refreshEntity);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (DatabaseErrors.IsUniqueViolation(ex))
        {
            return Conflict<AuthResponse>(
                "An account with this email already exists.",
                ApiErrorCodes.EmailAlreadyExists);
        }

        return Created(AuthMapper.ToResponse(user, tokens));
    }
}
