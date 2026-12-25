using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Jadded.Persistence.Context;

namespace Jadded.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class MigrationTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    private static string MigrationsFolder => Path.Combine(AppContext.BaseDirectory, "migrations");

    [PostgresFact]
    public async Task AllMigrations_ApplyFromEmpty_ThenNothing_AndTheLatestScriptsCanRunAgain()
    {
        var database = fixture.Database;
        var files = Directory.GetFiles(MigrationsFolder, "*.sql");
        const string Snapshot = "select string_agg(name || '|' || checksum || '|' || applied_at::text, ',' order by name) from public.schema_migrations";

        await database.MigrateAsync();
        var first = await database.ScalarAsync<string>(Snapshot);
        await database.MigrateAsync();

        Assert.Equal(first, await database.ScalarAsync<string>(Snapshot));
        Assert.Equal(files.Length + 1, await database.ScalarAsync<int>("select count(*) from public.schema_migrations"));

        foreach (var script in new[] { "0021_security_hardening.sql", "0022_user_blocks_and_mobile_version.sql", "0023_admin_kpis_audit.sql", "0024_terms_acceptance.sql", "0025_seo_thumbnails.sql", "0026_search_and_views.sql", "0027_listing_video.sql" })
        {
            await database.ExecuteAsync(await File.ReadAllTextAsync(Path.Combine(MigrationsFolder, script)));
        }
    }

    /// <summary>A value the model allows but the column cannot hold fails only on a real database.</summary>
    [PostgresFact]
    public async Task TextColumns_AreNeverNarrowerThanTheModel()
    {
        var database = fixture.Database;
        await database.MigrateAsync();
        var options = new DbContextOptionsBuilder<ApplicationDBContext>().UseNpgsql("Host=unused").Options;
        await using var context = new ApplicationDBContext(options);

        var narrow = new List<string>();
        foreach (var entity in context.Model.GetEntityTypes())
        {
            var table = StoreObjectIdentifier.Table(entity.GetTableName()!, entity.GetSchema());
            foreach (var property in entity.GetProperties())
            {
                // The role is limited by a check constraint to two short values.
                if (property.GetMaxLength() is not { } length || property.GetColumnName(table) is not { } column
                    || (table.Name, column) == ("users", "role"))
                {
                    continue;
                }

                var size = await database.ScalarAsync<int>(
                    "select coalesce(character_maximum_length, 2147483647)::int from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = $2",
                    table.Name, column);
                if (size < length) // zero means the column is missing
                {
                    narrow.Add($"{table.Name}.{column}: column {size}, model {length}");
                }
            }
        }

        Assert.Empty(narrow);
    }

    [PostgresFact]
    public async Task Migration0021_OnDirtyData_KeepsOneHolderPerPhone_AndAuditsTheOthers()
    {
        await using var database = await PostgresTestDatabase.CreateAsync();
        var folder = Directory.CreateTempSubdirectory("jadded-0020-");
        try
        {
            var files = Directory.GetFiles(MigrationsFolder, "*.sql").OrderBy(Path.GetFileName, StringComparer.Ordinal).ToList();
            foreach (var file in files.Where(f => string.CompareOrdinal(Path.GetFileName(f), "0021") < 0))
            {
                File.Copy(file, Path.Combine(folder.FullName, Path.GetFileName(file)));
            }

            await database.MigrateAsync(folder.FullName);

            // The oldest verified holder keeps the number, however it was typed.
            var keeper = await UserAsync(database, "01012345678", phoneVerified: true, age: 30);
            var duplicate = await UserAsync(database, "+201012345678", age: 20);
            var arabic = await UserAsync(database, "٠١٠١٢٣٤٥٦٧٨", age: 10);
            // A banned account keeps its number even against an older verified one.
            var verified = await UserAsync(database, "01112345678", phoneVerified: true, age: 30);
            var banned = await UserAsync(database, "1112345678", banned: true, age: 1);
            var deleted = await UserAsync(database, "01012345678", deleted: true, age: 40);
            var padded = await UserAsync(database, " 01212345678 ", age: 5);
            var odd = await UserAsync(database, "12345", age: 5);

            var next = files.Single(f => Path.GetFileName(f).StartsWith("0021", StringComparison.Ordinal));
            File.Copy(next, Path.Combine(folder.FullName, Path.GetFileName(next)));
            await database.MigrateAsync(folder.FullName);

            Assert.Equal("+201012345678", await PhoneAsync(database, keeper));
            Assert.Null(await PhoneAsync(database, duplicate));
            Assert.Null(await PhoneAsync(database, arabic));
            Assert.Null(await PhoneAsync(database, verified));
            Assert.Equal("+201112345678", await PhoneAsync(database, banned));
            Assert.Equal("+201012345678", await PhoneAsync(database, deleted));
            Assert.Equal("+201212345678", await PhoneAsync(database, padded));
            Assert.Equal("12345", await PhoneAsync(database, odd));

            var audited = await database.ScalarAsync<string>(
                "select string_agg(target || '=' || old_value, ',' order by target) from public.audit_log where action = 'PHONE_CLEARED_DUPLICATE'");
            var expected = new[] { duplicate, arabic, verified }.Select(id => $"user:{id}=678").Order(StringComparer.Ordinal);
            Assert.Equal(string.Join(',', expected), audited);
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    private static async Task<Guid> UserAsync(
        PostgresTestDatabase database,
        string phone,
        int age,
        bool phoneVerified = false,
        bool banned = false,
        bool deleted = false)
    {
        var id = Guid.NewGuid();
        await database.ExecuteAsync(
            """
            insert into public.users (id, full_name, email, password_hash, phone_number, is_phone_verified, is_banned, is_deleted, created_at)
            values ($1, 'Dirty', $2, '', $3, $4, $5, $6, now() - make_interval(days => $7))
            """,
            id, $"{id:N}@jadded.test", phone, phoneVerified, banned, deleted, age);
        return id;
    }

    private static Task<string?> PhoneAsync(PostgresTestDatabase database, Guid id) =>
        database.ScalarAsync<string?>("select phone_number from public.users where id = $1", id);
}
