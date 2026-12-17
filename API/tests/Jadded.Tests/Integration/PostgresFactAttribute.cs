namespace Jadded.Tests.Integration;

[AttributeUsage(AttributeTargets.Method)]
public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("JADDED_TEST_DB")))
        {
            Skip = "Requires PostgreSQL (set JADDED_TEST_DB to run integration tests).";
        }
    }
}
