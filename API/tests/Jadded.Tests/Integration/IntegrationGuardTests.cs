namespace Jadded.Tests.Integration;

/// <summary>Not skippable: these run everywhere.</summary>
public sealed class IntegrationGuardTests
{
    [Fact]
    public void Ci_MustProvideADatabase_SoIntegrationTestsAreNeverSkippedThere()
    {
        if (string.Equals(Environment.GetEnvironmentVariable("CI"), "true", StringComparison.OrdinalIgnoreCase))
        {
            Assert.True(PostgresTestDatabase.IsConfigured, "CI=true but JADDED_TEST_DB is not set: integration tests would be skipped.");
        }
    }

    [Theory]
    [InlineData("Host=ep-x.eu-central-1.aws.neon.tech;Database=a", false, false)]
    [InlineData("Host=ep-x.eu-central-1.aws.neon.tech;Database=a", true, true)]
    [InlineData("Host=localhost;Database=postgres", false, true)]
    public void HostedDatabases_AreRefusedUnlessAllowed(string connectionString, bool allowRemote, bool accepted)
    {
        var error = Record.Exception(() => PostgresTestDatabase.EnsureSafeHost(connectionString, allowRemote));

        Assert.Equal(accepted, error is null);
    }
}
