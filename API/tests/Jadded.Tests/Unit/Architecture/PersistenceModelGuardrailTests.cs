using System.Text.RegularExpressions;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Update;

namespace Jadded.Tests.Unit.Architecture;

public sealed partial class PersistenceModelGuardrailTests
{
    [GeneratedRegex("^[a-z][a-z0-9_]*$", RegexOptions.CultureInvariant)]
    private static partial Regex SnakeCaseRegex();

    private static ApplicationDBContext CreateNpgsqlModelContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDBContext>()
            .UseNpgsql("Host=localhost;Database=jadded_model_check")
            .Options;

        return new ApplicationDBContext(options);
    }

    [Fact]
    public void AllEntities_MapEveryColumnToLowercaseSnakeCase()
    {
        using var db = CreateNpgsqlModelContext();
        var offenders = new List<string>();

        foreach (var entityType in db.Model.GetEntityTypes())
        {
            var tableName = entityType.GetTableName();
            if (string.IsNullOrWhiteSpace(tableName) || !SnakeCaseRegex().IsMatch(tableName))
            {
                offenders.Add($"{entityType.ClrType.Name} -> table \"{tableName}\"");
                continue;
            }

            var storeObject = StoreObjectIdentifier.Table(tableName, entityType.GetSchema());
            foreach (var property in entityType.GetProperties())
            {
                var columnName = property.GetColumnName(storeObject);
                if (string.IsNullOrWhiteSpace(columnName) || !SnakeCaseRegex().IsMatch(columnName))
                {
                    offenders.Add($"{entityType.ClrType.Name}.{property.Name} -> \"{columnName}\"");
                }
            }
        }

        Assert.Empty(offenders);
    }

    [Fact]
    public void RefreshToken_MapsSoftDeleteColumnsToSnakeCase()
    {
        using var db = CreateNpgsqlModelContext();
        var entityType = db.Model.FindEntityType(typeof(RefreshToken));
        Assert.NotNull(entityType);

        var tableName = entityType.GetTableName();
        Assert.Equal("refresh_tokens", tableName);

        var storeObject = StoreObjectIdentifier.Table(tableName!, entityType.GetSchema());
        Assert.Equal("is_deleted", entityType.FindProperty(nameof(RefreshToken.IsDeleted))?.GetColumnName(storeObject));
        Assert.Equal("deleted_at", entityType.FindProperty(nameof(RefreshToken.DeletedAt))?.GetColumnName(storeObject));
        Assert.Equal("deleted_by", entityType.FindProperty(nameof(RefreshToken.DeletedBy))?.GetColumnName(storeObject));
    }

    [Fact]
    public void NewEntityInheritingBaseSoftDeleteAuditableEntity_MapsAuditAndCustomColumnsAutomaticallyWithoutExplicitConfig()
    {
        var options = new DbContextOptionsBuilder<ConventionSampleDbContext>()
            .UseNpgsql("Host=localhost;Database=jadded_model_check")
            .Options;

        using var db = new ConventionSampleDbContext(options);
        var entityType = db.Model.FindEntityType(typeof(ConventionSampleEntity));
        Assert.NotNull(entityType);

        var storeObject = StoreObjectIdentifier.Table("convention_samples", "public");
        Assert.Equal("id", entityType.FindProperty(nameof(ConventionSampleEntity.Id))?.GetColumnName(storeObject));
        Assert.Equal("sample_custom_field", entityType.FindProperty(nameof(ConventionSampleEntity.SampleCustomField))?.GetColumnName(storeObject));
        Assert.Equal("created_at", entityType.FindProperty(nameof(ConventionSampleEntity.CreatedAt))?.GetColumnName(storeObject));
        Assert.Equal("created_by", entityType.FindProperty(nameof(ConventionSampleEntity.CreatedBy))?.GetColumnName(storeObject));
        Assert.Equal("updated_at", entityType.FindProperty(nameof(ConventionSampleEntity.UpdatedAt))?.GetColumnName(storeObject));
        Assert.Equal("updated_by", entityType.FindProperty(nameof(ConventionSampleEntity.UpdatedBy))?.GetColumnName(storeObject));
        Assert.Equal("is_deleted", entityType.FindProperty(nameof(ConventionSampleEntity.IsDeleted))?.GetColumnName(storeObject));
        Assert.Equal("deleted_at", entityType.FindProperty(nameof(ConventionSampleEntity.DeletedAt))?.GetColumnName(storeObject));
        Assert.Equal("deleted_by", entityType.FindProperty(nameof(ConventionSampleEntity.DeletedBy))?.GetColumnName(storeObject));
        Assert.NotEmpty(entityType.GetDeclaredQueryFilters());
    }

    [GeneratedRegex(@"CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.([a-z0-9_]+)\s*\((.*?)\);\s*", RegexOptions.IgnoreCase | RegexOptions.Singleline | RegexOptions.CultureInvariant)]
    private static partial Regex CreateTableRegex();

    [GeneratedRegex(@"^\s*([a-z0-9_]+)\s+.*?REFERENCES\s+public\.([a-z0-9_]+)\s*\(\s*([a-z0-9_]+)\s*\)", RegexOptions.IgnoreCase | RegexOptions.Multiline | RegexOptions.CultureInvariant)]
    private static partial Regex ColumnForeignKeyRegex();

    [Fact]
    public void AllSqlForeignKeys_AreConfiguredInEfModel()
    {
        var repoRoot = FindRepoRoot();
        var sqlFiles = new List<string> { Path.Combine(repoRoot, "db", "baseline", "baseline.sql") };
        var migrationsDir = Path.Combine(repoRoot, "db", "migrations");
        sqlFiles.AddRange(Directory.GetFiles(migrationsDir, "*.sql").OrderBy(Path.GetFileName, StringComparer.Ordinal));

        var sqlForeignKeys = new List<(string Table, string Column, string PrincipalTable, string PrincipalColumn)>();
        foreach (var file in sqlFiles)
        {
            var sql = File.ReadAllText(file);
            foreach (Match tableMatch in CreateTableRegex().Matches(sql))
            {
                var tableName = tableMatch.Groups[1].Value;
                var body = tableMatch.Groups[2].Value;
                foreach (Match fkMatch in ColumnForeignKeyRegex().Matches(body))
                {
                    sqlForeignKeys.Add((
                        tableName,
                        fkMatch.Groups[1].Value,
                        fkMatch.Groups[2].Value,
                        fkMatch.Groups[3].Value));
                }
            }
        }

        Assert.NotEmpty(sqlForeignKeys);

        using var db = CreateNpgsqlModelContext();
        var entityByTable = db.Model.GetEntityTypes()
            .Where(e => e.GetTableName() is not null)
            .ToDictionary(e => e.GetTableName()!, StringComparer.OrdinalIgnoreCase);

        var missing = new List<string>();
        foreach (var (table, column, principalTable, principalColumn) in sqlForeignKeys)
        {
            if (!entityByTable.TryGetValue(table, out var dependent))
            {
                missing.Add($"{table}.{column} -> {principalTable}.{principalColumn} (dependent table not mapped)");
                continue;
            }

            var depStore = StoreObjectIdentifier.Table(table, dependent.GetSchema());
            var matched = dependent.GetForeignKeys().Any(fk =>
            {
                var actualPrincipalTable = fk.PrincipalEntityType.GetTableName();
                if (!string.Equals(actualPrincipalTable, principalTable, StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }

                var principalStore = StoreObjectIdentifier.Table(actualPrincipalTable!, fk.PrincipalEntityType.GetSchema());
                var fkCol = fk.Properties.SingleOrDefault()?.GetColumnName(depStore);
                var pkCol = fk.PrincipalKey.Properties.SingleOrDefault()?.GetColumnName(principalStore);
                return string.Equals(fkCol, column, StringComparison.OrdinalIgnoreCase)
                       && string.Equals(pkCol, principalColumn, StringComparison.OrdinalIgnoreCase);
            });

            if (!matched)
            {
                missing.Add($"{table}.{column} -> {principalTable}.{principalColumn}");
            }
        }

        Assert.Empty(missing);
    }

    [Fact]
    public void NewUserWithAuthChildren_OrdersUsersInsertBeforeChildTablesInNpgsqlBatch()
    {
        using var db = CreateNpgsqlModelContext();
        var now = new DateTime(2026, 12, 19, 17, 0, 0, DateTimeKind.Utc);
        var userId = Guid.NewGuid();

        // Deliberately add child entities before the parent User to prove ordering comes from FK metadata.
        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            TokenHash = "hash-1",
            ExpiresAt = now.AddDays(30),
            CreatedAt = now,
            UpdatedAt = now,
        });
        db.UserExternalLogins.Add(new UserExternalLogin
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Provider = ExternalAuthProviders.Google,
            ProviderSubject = "google-sub-batch",
            ProviderEmail = "batch@jadded.eg",
            CreatedAt = now,
            UpdatedAt = now,
        });
        db.OtpCodes.Add(new OtpCode
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Channel = OtpChannels.Email,
            Purpose = OtpPurposes.RegisterEmail,
            Destination = "batch@jadded.eg",
            CodeHash = "otp-hash",
            ExpiresAt = now.AddMinutes(10),
            CreatedAt = now,
            UpdatedAt = now,
        });
        db.Users.Add(new User
        {
            Id = userId,
            FullName = "Batch Order User",
            Email = "batch@jadded.eg",
            PasswordHash = string.Empty,
            Role = UserRoles.User,
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = now,
            UpdatedAt = now,
        });

        var adapterFactory = db.GetService<IUpdateAdapterFactory>();
        var batchPreparer = db.GetService<ICommandBatchPreparer>();
        var adapter = adapterFactory.Create();
        var entries = adapter.GetEntriesToSave();
        var commandOrder = batchPreparer.BatchCommands(entries, adapter)
            .SelectMany(batch => batch.ModificationCommands)
            .Select(cmd => cmd.TableName)
            .ToList();

        var usersIndex = commandOrder.IndexOf("users");
        var refreshIndex = commandOrder.IndexOf("refresh_tokens");
        var externalIndex = commandOrder.IndexOf("user_external_logins");
        var otpIndex = commandOrder.IndexOf("otp_codes");

        Assert.True(usersIndex >= 0, "Expected insert for 'users'.");
        Assert.True(refreshIndex > usersIndex, $"Expected 'users' ({usersIndex}) before 'refresh_tokens' ({refreshIndex}).");
        Assert.True(externalIndex > usersIndex, $"Expected 'users' ({usersIndex}) before 'user_external_logins' ({externalIndex}).");
        Assert.True(otpIndex > usersIndex, $"Expected 'users' ({usersIndex}) before 'otp_codes' ({otpIndex}).");
    }

    private static string FindRepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            if (File.Exists(Path.Combine(dir.FullName, "db", "baseline", "baseline.sql")))
            {
                return dir.FullName;
            }

            dir = dir.Parent;
        }

        throw new DirectoryNotFoundException("Could not locate repository root containing db/baseline/baseline.sql.");
    }

    private sealed class ConventionSampleEntity : BaseSoftDeleteAuditableEntity<Guid>
    {
        public string SampleCustomField { get; set; } = string.Empty;
    }

    private sealed class ConventionSampleDbContext(DbContextOptions<ConventionSampleDbContext> options)
        : DbContext(options)
    {
        public DbSet<ConventionSampleEntity> Samples => Set<ConventionSampleEntity>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            modelBuilder.Entity<ConventionSampleEntity>().ToTable("convention_samples", "public");
            ApplicationDBContext.ApplyAuditAndSnakeCaseConventions(modelBuilder);
        }
    }
}
