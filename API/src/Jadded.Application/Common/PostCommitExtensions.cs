using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Common;

public static class PostCommitExtensions
{
    /// <summary>Runs <paramref name="action"/> once the request's transaction commits, or now when there is none.</summary>
    public static async Task RunAfterCommitAsync(this IPostCommitActions postCommit, Func<CancellationToken, Task> action)
    {
        ArgumentNullException.ThrowIfNull(postCommit);
        ArgumentNullException.ThrowIfNull(action);

        if (postCommit.IsActive)
        {
            postCommit.Register((committed, ct) => committed ? action(ct) : Task.CompletedTask);
            return;
        }

        await action(CancellationToken.None);
    }
}
