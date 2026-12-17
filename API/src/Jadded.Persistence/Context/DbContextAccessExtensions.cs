using Microsoft.EntityFrameworkCore;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Persistence.Context;

internal static class DbContextAccessExtensions
{
    public static DbContext AsEfDbContext(this IApplicationDBContext db) =>
        db as DbContext ?? throw new InvalidOperationException(
            $"Expected an EF Core DbContext implementation of {nameof(IApplicationDBContext)}, got {db.GetType().Name}.");
}
