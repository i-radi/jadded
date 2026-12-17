namespace RadiBoilerplate.Domain.Settings;

public sealed class AppSettingRecord
{
    public string Key { get; set; } = string.Empty;
    public string ValueJson { get; set; } = "{}";
    public DateTime UpdatedAt { get; set; }
}
