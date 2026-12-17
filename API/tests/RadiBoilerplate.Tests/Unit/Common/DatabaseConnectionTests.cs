using Microsoft.Extensions.Configuration;
using Npgsql;
using RadiBoilerplate.Persistence;

namespace RadiBoilerplate.Tests.Unit.Common;

public sealed class DatabaseConnectionTests
{
    [Fact]
    public void From_ParsesNeonPostgresUriWithSslRequire()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["DATABASE_URL"] = "postgresql://neondb_owner:secret%23123@ep-cool-rain-1234.us-east-2.aws.neon.tech/neondb?sslmode=require",
            })
            .Build();

        var cs = DatabaseConnection.From(config);
        Assert.NotNull(cs);

        var parsed = new NpgsqlConnectionStringBuilder(cs);
        Assert.Equal("ep-cool-rain-1234.us-east-2.aws.neon.tech", parsed.Host);
        Assert.Equal("neondb", parsed.Database);
        Assert.Equal("neondb_owner", parsed.Username);
        Assert.Equal("secret#123", parsed.Password);
        Assert.Equal(SslMode.Require, parsed.SslMode);
    }

    [Fact]
    public void DirectFrom_PrefersDirectDatabaseOverPooledDatabase()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["DATABASE_URL"] = "postgresql://user:pass@ep-pooler.neon.tech/neondb",
                ["DIRECT_DATABASE_URL"] = "postgresql://user:pass@ep-direct.neon.tech/neondb",
            })
            .Build();

        var pooled = new NpgsqlConnectionStringBuilder(DatabaseConnection.From(config)!);
        var direct = new NpgsqlConnectionStringBuilder(DatabaseConnection.DirectFrom(config)!);

        Assert.Equal("ep-pooler.neon.tech", pooled.Host);
        Assert.Equal("ep-direct.neon.tech", direct.Host);
    }
}
