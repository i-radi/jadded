using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Application.Common;

/// <summary>Add Email to PasswordHasherService compatibility check and IAppSettingsStore updates.</summary>
public interface IPasswordHasherExtended : IPasswordHasherService
{
    void SpendTime();
}
