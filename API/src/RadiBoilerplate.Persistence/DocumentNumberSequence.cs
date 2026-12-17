using System.Data;
using Microsoft.EntityFrameworkCore;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.Persistence.Context;

namespace RadiBoilerplate.Persistence;

public sealed class DocumentNumberSequence(ApplicationDBContext db) : IDocumentNumberSequence
{
    public async Task<long> NextAsync(string sequenceName, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(sequenceName);
        if (!db.Database.IsRelational())
        {
            return DateTime.UtcNow.Ticks;
        }

        var conn = db.Database.GetDbConnection();
        var shouldClose = conn.State != ConnectionState.Open;
        if (shouldClose)
        {
            await conn.OpenAsync(cancellationToken);
        }

        try
        {
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT nextval(@seq)";
            var param = cmd.CreateParameter();
            param.ParameterName = "@seq";
            param.Value = sequenceName;
            cmd.Parameters.Add(param);
            var scalar = await cmd.ExecuteScalarAsync(cancellationToken);
            return Convert.ToInt64(scalar, System.Globalization.CultureInfo.InvariantCulture);
        }
        finally
        {
            if (shouldClose)
            {
                await conn.CloseAsync();
            }
        }
    }
}
