using System.Globalization;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Npgsql;
using Jadded.Persistence;

namespace Jadded.Tests.Integration;

/// <summary>
/// A throwaway database next to the one named in <c>JADDED_TEST_DB</c>. That database is only used to
/// create and drop; nothing is ever read from or written to it.
/// </summary>
public sealed class PostgresTestDatabase : IAsyncDisposable
{
    public const string Variable = "JADDED_TEST_DB";
    private readonly string _adminConnectionString;
    private readonly string _name;

    private PostgresTestDatabase(string adminConnectionString, string name)
    {
        _adminConnectionString = adminConnectionString;
        _name = name;
        ConnectionString = new NpgsqlConnectionStringBuilder(adminConnectionString)
        {
            Database = name,
            MaxPoolSize = 20,
            IncludeErrorDetail = true,
        }.ConnectionString;
        DataSource = NpgsqlDataSource.Create(ConnectionString);
    }

    public string ConnectionString { get; }

    public NpgsqlDataSource DataSource { get; }

    public static bool IsConfigured => !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(Variable));

    /// <summary>A hosted database is refused unless the run says it is meant.</summary>
    public static void EnsureSafeHost(string connectionString, bool allowRemote)
    {
        var host = new NpgsqlConnectionStringBuilder(connectionString).Host ?? string.Empty;
        if (!allowRemote && host.Contains("neon.tech", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                $"{Variable} points at a neon.tech host. Set JADDED_TEST_DB_ALLOW_REMOTE=1 if that is intended.");
        }
    }

    public static async Task<PostgresTestDatabase> CreateAsync()
    {
        var admin = DatabaseConnection.Normalize(Environment.GetEnvironmentVariable(Variable)!);
        EnsureSafeHost(admin, Environment.GetEnvironmentVariable("JADDED_TEST_DB_ALLOW_REMOTE") == "1");

        var name = "jadded_it_" + Guid.NewGuid().ToString("N");
        await using var connection = new NpgsqlConnection(admin);
        await connection.OpenAsync();
        // template0 lets several test classes create their databases at the same time.
        await using var command = new NpgsqlCommand($"create database {name} template template0 encoding 'UTF8'", connection);
        await command.ExecuteNonQueryAsync();
        return new PostgresTestDatabase(admin, name);
    }

    public Task MigrateAsync(string? directory = null)
    {
        var options = new MigrationOptions
        {
            Directory = directory ?? Path.Combine(AppContext.BaseDirectory, "migrations"),
            BaselineFile = Path.Combine(AppContext.BaseDirectory, "baseline", "baseline.sql"),
        };
        return new DatabaseMigrator(DataSource, Options.Create(options), NullLogger<DatabaseMigrator>.Instance)
            .StartAsync(CancellationToken.None);
    }

    public async Task<int> ExecuteAsync(string sql, params object[] parameters)
    {
        await using var command = Command(sql, parameters);
        return await command.ExecuteNonQueryAsync();
    }

    public async Task<T> ScalarAsync<T>(string sql, params object[] parameters)
    {
        await using var command = Command(sql, parameters);
        var value = await command.ExecuteScalarAsync();
        return value is null or DBNull ? default! : (T)Convert.ChangeType(value, typeof(T), CultureInfo.InvariantCulture);
    }

    /// <summary>The violated constraint's name, or null when the statement succeeded.</summary>
    public async Task<string?> ViolationAsync(string sql, params object[] parameters)
    {
        try
        {
            await ExecuteAsync(sql, parameters);
            return null;
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            return ex.ConstraintName;
        }
    }

    public async ValueTask DisposeAsync()
    {
        await DataSource.DisposeAsync();
        await using (var pooled = new NpgsqlConnection(ConnectionString))
        {
            NpgsqlConnection.ClearPool(pooled);
        }

        await using var connection = new NpgsqlConnection(_adminConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand($"drop database if exists {_name} with (force)", connection);
        await command.ExecuteNonQueryAsync();
    }

    // Parameters are written $1, $2, ... in the statement.
    private NpgsqlCommand Command(string sql, object[] parameters)
    {
        var command = DataSource.CreateCommand(sql);
        foreach (var value in parameters)
        {
            command.Parameters.Add(new NpgsqlParameter { Value = value });
        }

        return command;
    }
}

/// <summary>One database per test class. Does nothing when the variable is unset, so the tests can skip.</summary>
public class PostgresFixture : IAsyncLifetime
{
    private PostgresTestDatabase? _database;

    public PostgresTestDatabase Database => _database ?? throw new InvalidOperationException("No test database.");

    public virtual async Task InitializeAsync()
    {
        if (PostgresTestDatabase.IsConfigured)
        {
            _database = await PostgresTestDatabase.CreateAsync();
        }
    }

    public virtual async Task DisposeAsync()
    {
        if (_database is not null)
        {
            await _database.DisposeAsync();
        }
    }
}
