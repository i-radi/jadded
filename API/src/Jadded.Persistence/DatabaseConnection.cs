using Microsoft.Extensions.Configuration;
using Npgsql;

namespace Jadded.Persistence;

public static class DatabaseConnection
{
    public static string? From(IConfiguration configuration)
    {
        if (configuration.GetConnectionString("Database") is { Length: > 0 } whole)
        {
            return Normalize(whole);
        }

        if (configuration.GetConnectionString("DefaultConnection") is { Length: > 0 } def)
        {
            return Normalize(def);
        }

        if (configuration["DATABASE_URL"] is { Length: > 0 } databaseUrl)
        {
            return Normalize(databaseUrl);
        }

        var host = configuration["Database:Host"];
        if (string.IsNullOrWhiteSpace(host))
        {
            return null;
        }

        return new NpgsqlConnectionStringBuilder
        {
            Host = host,
            Port = int.TryParse(configuration["Database:Port"], out var port) ? port : 5432,
            Database = configuration["Database:Name"] is { Length: > 0 } name ? name : "jadded",
            Username = configuration["Database:User"] is { Length: > 0 } user ? user : "jadded",
            Password = configuration["Database:Password"],
            SslMode = SslMode.Prefer,
            MaxPoolSize = int.TryParse(configuration["Database:MaxPoolSize"], out var pool) ? pool : 20,
            Timeout = 30,
            CommandTimeout = 30,
            KeepAlive = 30,
            ConnectionIdleLifetime = 60,
            ConnectionPruningInterval = 10,
        }.ConnectionString;
    }

    public static string? DirectFrom(IConfiguration configuration)
    {
        if (configuration.GetConnectionString("DirectDatabase") is { Length: > 0 } direct)
        {
            return Normalize(direct);
        }

        if (configuration["DIRECT_DATABASE_URL"] is { Length: > 0 } directUrl)
        {
            return Normalize(directUrl);
        }

        return From(configuration);
    }

    public static string Normalize(string value)
    {
        var trimmed = value.Trim();
        if (!trimmed.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
            && !trimmed.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed;
        }

        var uri = new Uri(trimmed);
        var userInfo = uri.UserInfo.Split(':', 2);
        var username = userInfo.Length > 0 ? Uri.UnescapeDataString(userInfo[0]) : string.Empty;
        var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty;
        var database = uri.AbsolutePath.TrimStart('/');

        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = string.IsNullOrWhiteSpace(database) ? "neondb" : Uri.UnescapeDataString(database),
            Username = username,
            Password = password,
            SslMode = SslMode.Require,
            MaxPoolSize = 20,
            Timeout = 30,
            CommandTimeout = 30,
            KeepAlive = 30,
            ConnectionIdleLifetime = 60,
            ConnectionPruningInterval = 10,
        };

        var query = uri.Query.TrimStart('?');
        if (!string.IsNullOrWhiteSpace(query))
        {
            foreach (var part in query.Split('&', StringSplitOptions.RemoveEmptyEntries))
            {
                var kv = part.Split('=', 2);
                var key = Uri.UnescapeDataString(kv[0]).ToLowerInvariant();
                var val = kv.Length > 1 ? Uri.UnescapeDataString(kv[1]) : string.Empty;
                if (key == "sslmode" && Enum.TryParse<SslMode>(val, true, out var sslMode))
                {
                    builder.SslMode = sslMode;
                }
                else if (key == "maxpoolsize" && int.TryParse(val, out var maxPool) && maxPool > 0)
                {
                    builder.MaxPoolSize = maxPool;
                }
                else if (key == "commandtimeout" && int.TryParse(val, out var cmdTimeout) && cmdTimeout > 0)
                {
                    builder.CommandTimeout = cmdTimeout;
                }
                else if (key is "timeout" or "connect_timeout" && int.TryParse(val, out var connectTimeout) && connectTimeout > 0)
                {
                    builder.Timeout = connectTimeout;
                }
                else if (key == "keepalive" && int.TryParse(val, out var keepAlive) && keepAlive >= 0)
                {
                    builder.KeepAlive = keepAlive;
                }
            }
        }

        return builder.ConnectionString;
    }
}
