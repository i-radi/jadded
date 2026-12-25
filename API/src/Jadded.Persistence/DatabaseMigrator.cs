using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Npgsql;

namespace Jadded.Persistence;

public sealed class MigrationOptions
{
    public const string SectionName = "Migrations";

    public bool Enabled { get; set; } = true;
    public string Directory { get; set; } = "";
    public string BaselineFile { get; set; } = "";
    public int LockWaitSeconds { get; set; } = 300;
    public int CommandTimeoutSeconds { get; set; } = 600;
    public int LockTimeoutSeconds { get; set; } = 30;
}

public sealed partial class DatabaseMigrator : IHostedService
{
    public const string BaselineMarker = "baseline:0000";
    private const long _lockKey = 7_236_001;

    // The baseline is "already applied" when schema_migrations holds the marker row that BuildAsync
    // writes in the same transaction as the baseline, or (for databases provisioned by running
    // baseline.sql by hand) when the core users table exists. Never key this on a table that a
    // later migration may drop.
    private const string _baselineAppliedSql =
        "select exists (select 1 from public.schema_migrations where name = '" + BaselineMarker + "')"
        + " or to_regclass('public.users') is not null";
    private readonly Func<NpgsqlDataSource> _dbAccessor;
    private readonly Func<string?> _directConnectionAccessor;
    private readonly IOptions<MigrationOptions> _options;
    private readonly ILogger<DatabaseMigrator> _logger;

    public DatabaseMigrator(IServiceProvider services, IOptions<MigrationOptions> options, ILogger<DatabaseMigrator> logger)
    {
        _dbAccessor = () => services.GetRequiredService<NpgsqlDataSource>();
        _directConnectionAccessor = () =>
        {
            var config = services.GetService<IConfiguration>();
            return config is null ? null : DatabaseConnection.DirectFrom(config);
        };
        _options = options;
        _logger = logger;
    }

    public DatabaseMigrator(NpgsqlDataSource db, IOptions<MigrationOptions> options, ILogger<DatabaseMigrator> logger)
    {
        _dbAccessor = () => db;
        _directConnectionAccessor = () => null;
        _options = options;
        _logger = logger;
    }

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        var settings = _options.Value;
        if (!settings.Enabled)
        {
            return;
        }

        var directory = settings.Directory.Length > 0 ? settings.Directory : Path.Combine(AppContext.BaseDirectory, "migrations");
        List<string> files = [];
        if (Directory.Exists(directory))
        {
            files = [.. Directory.GetFiles(directory, "*.sql").OrderBy(Path.GetFileName, StringComparer.Ordinal)];
        }
        else
        {
            LogNoFolder(directory);
        }

        NpgsqlConnection conn;
        var directCs = _directConnectionAccessor();
        if (!string.IsNullOrWhiteSpace(directCs))
        {
            conn = new NpgsqlConnection(directCs);
            await conn.OpenAsync(cancellationToken);
        }
        else
        {
            var db = _dbAccessor();
            conn = await db.OpenConnectionAsync(cancellationToken);
        }

        await using var ownedConn = conn;
        await AcquireMigrationLockAsync(conn, settings, cancellationToken);
        try
        {
            await Execute(conn, "create table if not exists public.schema_migrations (name text primary key, checksum text not null, applied_at timestamptz not null default now())", null, 30, cancellationToken);
            if (!await Scalar(conn, _baselineAppliedSql, cancellationToken))
            {
                await BuildAsync(conn, settings, cancellationToken);
            }

            var applied = await AppliedAsync(conn, cancellationToken);
            foreach (var file in files)
            {
                var name = Path.GetFileName(file);
                var sql = await File.ReadAllTextAsync(file, cancellationToken);
                var checksum = Checksum(sql);

                if (applied.TryGetValue(name, out var before))
                {
                    if (before != checksum)
                    {
                        LogEdited(name);
                    }

                    continue;
                }

                await using var tx = await conn.BeginTransactionAsync(cancellationToken);
                try
                {
                    if (settings.LockTimeoutSeconds > 0)
                    {
                        await Execute(conn, $"set local lock_timeout = '{settings.LockTimeoutSeconds}s'", tx, 30, cancellationToken);
                    }

                    await Execute(conn, sql, tx, settings.CommandTimeoutSeconds, cancellationToken);
                    await RecordMigrationAsync(conn, name, checksum, tx, cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    LogApplied(name);
                }
                catch
                {
                    await tx.RollbackAsync(CancellationToken.None);
                    throw;
                }
            }
        }
        finally
        {
            await ReleaseMigrationLockAsync(conn, CancellationToken.None);
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    private async Task BuildAsync(NpgsqlConnection conn, MigrationOptions settings, CancellationToken ct)
    {
        var baseline = settings.BaselineFile.Length > 0
            ? settings.BaselineFile
            : Path.Combine(AppContext.BaseDirectory, "baseline", "baseline.sql");
        var seed = Path.Combine(Path.GetDirectoryName(baseline)!, "seed.sql");

        var baselineSql = await File.ReadAllTextAsync(baseline, ct);
        var seedSql = File.Exists(seed) ? await File.ReadAllTextAsync(seed, ct) : string.Empty;

        await using var tx = await conn.BeginTransactionAsync(ct);
        try
        {
            await Execute(conn, baselineSql, tx, settings.CommandTimeoutSeconds, ct);
            if (!string.IsNullOrWhiteSpace(seedSql))
            {
                await Execute(conn, seedSql, tx, settings.CommandTimeoutSeconds, ct);
            }

            await RecordMigrationAsync(conn, BaselineMarker, Checksum(baselineSql), tx, ct);
            await tx.CommitAsync(ct);
            LogBaselineApplied();
        }
        catch
        {
            await tx.RollbackAsync(CancellationToken.None);
            throw;
        }
    }

    private static async Task AcquireMigrationLockAsync(NpgsqlConnection conn, MigrationOptions settings, CancellationToken ct)
    {
        var deadline = DateTimeOffset.UtcNow.AddSeconds(Math.Max(1, settings.LockWaitSeconds));
        while (true)
        {
            if (await Scalar(conn, $"select pg_try_advisory_lock({_lockKey})", ct))
            {
                return;
            }

            if (DateTimeOffset.UtcNow >= deadline)
            {
                throw new TimeoutException($"Timed out after {settings.LockWaitSeconds}s waiting for the database migration lock.");
            }

            await Task.Delay(TimeSpan.FromMilliseconds(250), ct);
        }
    }

    private static Task ReleaseMigrationLockAsync(NpgsqlConnection conn, CancellationToken ct) =>
        Execute(conn, $"select pg_advisory_unlock({_lockKey})", null, 30, ct);

    private static async Task<Dictionary<string, string>> AppliedAsync(NpgsqlConnection conn, CancellationToken ct)
    {
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        await using var cmd = new NpgsqlCommand("select name, checksum from public.schema_migrations", conn);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            map[reader.GetString(0)] = reader.GetString(1);
        }

        return map;
    }

    private static async Task RecordMigrationAsync(NpgsqlConnection conn, string name, string checksum, NpgsqlTransaction tx, CancellationToken ct)
    {
        await using var cmd = new NpgsqlCommand("insert into public.schema_migrations (name, checksum) values (@n, @c) on conflict (name) do nothing", conn, tx);
        cmd.Parameters.AddWithValue("@n", name);
        cmd.Parameters.AddWithValue("@c", checksum);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static async Task Execute(NpgsqlConnection conn, string sql, NpgsqlTransaction? tx, int timeoutSeconds, CancellationToken ct)
    {
        await using var cmd = new NpgsqlCommand(sql, conn, tx) { CommandTimeout = timeoutSeconds };
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static async Task<bool> Scalar(NpgsqlConnection conn, string sql, CancellationToken ct)
    {
        await using var cmd = new NpgsqlCommand(sql, conn);
        return Convert.ToBoolean(await cmd.ExecuteScalarAsync(ct), System.Globalization.CultureInfo.InvariantCulture);
    }

    private static string Checksum(string content) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(content)));

    [LoggerMessage(Level = LogLevel.Information, Message = "Migration folder '{Folder}' not found; skipping SQL migrations.")]
    private partial void LogNoFolder(string folder);

    [LoggerMessage(Level = LogLevel.Information, Message = "Applied database baseline and seed.")]
    private partial void LogBaselineApplied();

    [LoggerMessage(Level = LogLevel.Information, Message = "Applied SQL migration '{FileName}'.")]
    private partial void LogApplied(string fileName);

    [LoggerMessage(Level = LogLevel.Warning, Message = "SQL migration '{FileName}' was modified after being applied; skipping re-run.")]
    private partial void LogEdited(string fileName);
}
