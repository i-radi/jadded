using System.Text.RegularExpressions;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;
using Jadded.Persistence.Context;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;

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
