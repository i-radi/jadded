namespace RadiBoilerplate.Tests.Integration;

[AttributeUsage(AttributeTargets.Method)]
public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("RADIBOILERPLATE_TEST_DB")))
        {
            Skip = "Requires PostgreSQL (set RADIBOILERPLATE_TEST_DB to run integration tests).";
        }
    }
}
