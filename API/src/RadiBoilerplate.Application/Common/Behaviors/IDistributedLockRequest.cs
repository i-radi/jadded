namespace RadiBoilerplate.Application.Common.Behaviors;

public static class LockDurations
{
    public static readonly TimeSpan Default = TimeSpan.FromSeconds(30);
    public static readonly TimeSpan Quick = TimeSpan.FromSeconds(15);
    public static readonly TimeSpan Extended = TimeSpan.FromMinutes(2);
}

public interface IDistributedLockRequest
{
    string GetLockKey(ICurrentUser currentUser);
    TimeSpan LockDuration => LockDurations.Default;
    string LockContentionMessage => "Another operation is already in progress for this resource. Please retry shortly.";
}
