using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace RadiBoilerplate.Persistence.Configurations;

internal static class ConcurrencyTokenExtensions
{
    public const string XminColumn = "xmin";

    public static void HasXminConcurrencyToken<TEntity>(this EntityTypeBuilder<TEntity> builder) where TEntity : class =>
        builder.Property<uint>(XminColumn)
            .HasColumnName(XminColumn)
            .HasColumnType("xid")
            .ValueGeneratedOnAddOrUpdate()
            .IsConcurrencyToken();
}
