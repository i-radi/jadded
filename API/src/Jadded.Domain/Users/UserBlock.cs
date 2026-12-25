using Jadded.Domain.Commons;

namespace Jadded.Domain.Users;

/// <summary>
/// One user hiding another, keyed by (BlockerId, BlockedId). Unblocking removes the row physically,
/// which is why it carries <see cref="IEphemeralEntity"/>.
/// </summary>
public sealed class UserBlock : BaseSoftDeleteAuditableEntity, IEphemeralEntity
{
    public Guid BlockerId { get; set; }
    public Guid BlockedId { get; set; }
}
