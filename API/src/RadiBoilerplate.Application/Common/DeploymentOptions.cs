namespace RadiBoilerplate.Application.Common;

public sealed class DeploymentOptions
{
    public const string SectionName = "Deployment";

    public string Environment { get; set; } = "sit";

    public static bool IsKnown(string? environment) =>
        string.Equals(environment, "development", StringComparison.OrdinalIgnoreCase)
        || string.Equals(environment, "qa", StringComparison.OrdinalIgnoreCase)
        || string.Equals(environment, "sit", StringComparison.OrdinalIgnoreCase)
        || string.Equals(environment, "staging", StringComparison.OrdinalIgnoreCase)
        || string.Equals(environment, "uat", StringComparison.OrdinalIgnoreCase)
        || string.Equals(environment, "production", StringComparison.OrdinalIgnoreCase);

    public bool IsProductionDeployment =>
        string.Equals(Environment, "production", StringComparison.OrdinalIgnoreCase);
}
