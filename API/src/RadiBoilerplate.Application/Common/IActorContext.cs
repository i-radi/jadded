using System.Security.Cryptography;
using System.Text;

namespace RadiBoilerplate.Application.Common;

public interface IActorContext
{
    Guid? ActorId();
}

public static class SystemActorScope
{
    private static readonly AsyncLocal<Guid?> Current = new();

    public static Guid? CurrentActorId => Current.Value;

    public static IDisposable Begin(string jobName)
    {
        var previous = Current.Value;
        Current.Value = SystemActors.For(jobName);
        return new Restore(previous);
    }

    private sealed class Restore(Guid? previous) : IDisposable
    {
        public void Dispose() => Current.Value = previous;
    }
}

public static class SystemActors
{
    public static Guid For(string jobName)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(jobName);
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes("system:" + jobName));
        var bytes = hash.AsSpan(0, 16).ToArray();
        bytes[7] = (byte)((bytes[7] & 0x0F) | 0x50);
        bytes[8] = (byte)((bytes[8] & 0x3F) | 0x80);
        return new Guid(bytes);
    }
}
