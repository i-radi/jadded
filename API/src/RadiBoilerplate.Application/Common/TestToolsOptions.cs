namespace RadiBoilerplate.Application.Common;

public sealed class TestToolsOptions
{
    public const string SectionName = "TestTools";

    /// <summary>Must remain false in Production. Enables deterministic test stubs (static OTP / stub payments).</summary>
    public bool Enabled { get; set; }
}
