using FluentValidation;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using RadiBoilerplate.Application.Common;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Application.Common.Behaviors;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Tests.Unit.Pipeline;

public sealed class RequestPipelineTests
{
    [Fact]
    public async Task ValidationBehavior_ThrowsValidationException_WithCamelCaseFields()
    {
        var behavior = new ValidationBehavior<TestCommand, Response<string>>([new TestCommandValidator()]);
        var ex = await Assert.ThrowsAsync<RadiBoilerplate.Application.Common.ValidationException>(() =>
            behavior.Handle(new TestCommand(string.Empty), _ => Task.FromResult(new Response<string>("ok")), CancellationToken.None));

        Assert.True(ex.Details.ContainsKey("name"));
    }

    [Fact]
    public async Task IdempotencyBehavior_RequiresHeader_AndReplaysCachedResponse()
    {
        var headers = new InMemoryHeaderAccessor();
        var store = new InMemoryIdempotencyStore();
        var user = new TestUser(Guid.NewGuid());
        var completion = new IdempotencyCompletion();
        var behavior = new IdempotencyBehavior<IdempotentCmd, Response<string>>(
            store,
            headers,
            user,
            completion,
            NullLogger<IdempotencyBehavior<IdempotentCmd, Response<string>>>.Instance);

        await Assert.ThrowsAsync<RadiBoilerplate.Application.Common.ValidationException>(() =>
            behavior.Handle(new IdempotentCmd("alpha"), _ => Task.FromResult(new ResponseHandler().Success<string>("first")), CancellationToken.None));

        headers.RequestHeaders[IIdempotentRequest.IdempotencyKeyHeader] = "key-123";
        var calls = 0;

        var first = await behavior.Handle(new IdempotentCmd("alpha"), _ =>
        {
            calls++;
            return Task.FromResult(new ResponseHandler().Success<string>("first"));
        }, CancellationToken.None);

        var second = await behavior.Handle(new IdempotentCmd("alpha"), _ =>
        {
            calls++;
            return Task.FromResult(new ResponseHandler().Success<string>("second"));
        }, CancellationToken.None);

        Assert.Equal(1, calls);
        Assert.Equal("first", first.Data);
        Assert.Equal("first", second.Data);
        Assert.Equal("true", headers.ResponseHeaders[IIdempotentRequest.ReplayedHeader]);
    }

    public sealed record TestCommand(string Name) : IRequest<Response<string>>;

    public sealed class TestCommandValidator : AbstractValidator<TestCommand>
    {
        public TestCommandValidator()
        {
            RuleFor(x => x.Name).NotEmpty().WithMessage("Name is required");
        }
    }

    public sealed record IdempotentCmd(string Value) : IRequest<Response<string>>, IIdempotentRequest
    {
        public string GetLockKey(ICurrentUser currentUser) => $"cmd:{Value}";
    }

    private sealed class TestUser(Guid id) : ICurrentUser
    {
        public Guid Id => id;
        public string Email => "test@example.com";
        public Guid? SessionId => null;
    }

    private sealed class InMemoryHeaderAccessor : IRequestHeaderAccessor
    {
        public Dictionary<string, string> RequestHeaders { get; } = new(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, string> ResponseHeaders { get; } = new(StringComparer.OrdinalIgnoreCase);
        public string? GetHeader(string name) => RequestHeaders.GetValueOrDefault(name);
        public void SetResponseHeader(string name, string value) => ResponseHeaders[name] = value;
    }

    private sealed class InMemoryIdempotencyStore : IIdempotencyStore
    {
        private readonly Dictionary<string, (Guid Id, string RequestName, string Hash, Guid? UserId, int StatusCode, string Json, bool Pending)> _rows = new();

        public Task<IdempotencyReservation> ReserveAsync(string idempotencyKey, string requestName, string requestHash, Guid? userId, TimeSpan pendingLease, CancellationToken cancellationToken = default)
        {
            if (_rows.TryGetValue(idempotencyKey, out var row))
            {
                return Task.FromResult(new IdempotencyReservation(
                    row.Id,
                    new StoredIdempotencyResult(row.RequestName, row.Hash, row.UserId, row.StatusCode, row.Json, row.Pending)));
            }

            var id = Guid.NewGuid();
            _rows[idempotencyKey] = (id, requestName, requestHash, userId, 0, "{}", true);
            return Task.FromResult(new IdempotencyReservation(id, null));
        }

        public Task CompleteAsync(Guid reservationId, int statusCode, string responseJson, TimeSpan ttl, CancellationToken cancellationToken = default)
        {
            var entry = _rows.First(kv => kv.Value.Id == reservationId);
            var v = entry.Value;
            _rows[entry.Key] = (v.Id, v.RequestName, v.Hash, v.UserId, statusCode, responseJson, false);
            return Task.CompletedTask;
        }

        public Task CompleteInTransactionAsync(IApplicationDBContext db, Guid reservationId, int statusCode, string responseJson, TimeSpan ttl, CancellationToken cancellationToken = default) =>
            CompleteAsync(reservationId, statusCode, responseJson, ttl, cancellationToken);

        public Task ReleaseAsync(Guid reservationId, CancellationToken cancellationToken = default)
        {
            var key = _rows.FirstOrDefault(kv => kv.Value.Id == reservationId).Key;
            if (key is not null)
            {
                _rows.Remove(key);
            }

            return Task.CompletedTask;
        }

        public Task<int> PurgeExpiredAsync(CancellationToken cancellationToken = default) => Task.FromResult(0);
    }
}
