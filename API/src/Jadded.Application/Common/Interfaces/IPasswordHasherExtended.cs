using Jadded.Application.Common.Interfaces;

namespace Jadded.Application.Common;

/// <summary>Add Email to PasswordHasherService compatibility check and IAppSettingsStore updates.</summary>
public interface IPasswordHasherExtended : IPasswordHasherService
{
    void SpendTime();
}
