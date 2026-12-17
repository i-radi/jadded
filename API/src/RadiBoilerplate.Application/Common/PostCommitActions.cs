using Microsoft.Extensions.Logging;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Application.Common;

public sealed partial class PostCommitActions(ILogger<PostCommitActions> logger) : IPostCommitActions
{
    private readonly List<Func<bool, CancellationToken, Task>> _actions = [];

    public bool IsActive { get; private set; }

    public bool TryBegin()
    {
        if (IsActive)
        {
            return false;
        }

        IsActive = true;
        return true;
    }

    public void Register(Func<bool, CancellationToken, Task> action)
    {
        ArgumentNullException.ThrowIfNull(action);
        if (!IsActive)
        {
            throw new InvalidOperationException("Post-commit actions can only be registered inside a transactional request.");
        }

        _actions.Add(action);
    }

    public async Task CompleteAsync(bool committed, CancellationToken ct)
    {
        var actions = _actions.ToList();
        _actions.Clear();
        IsActive = false;
        foreach (var action in actions)
        {
            try
            {
                await action(committed, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogActionFailed(logger, committed, ex);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "A post-commit action failed (committed={Committed}); the request outcome is unchanged")]
    private static partial void LogActionFailed(ILogger logger, bool committed, Exception exception);
}
