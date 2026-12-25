namespace Jadded.Application.Common;

public static class DatabaseErrors
{
    public const string UniqueViolationState = "23505";
    public const string ForeignKeyViolationState = "23503";

    public static bool IsUniqueViolation(Exception ex) => HasSqlState(ex, UniqueViolationState);

    public static bool IsForeignKeyViolation(Exception ex) => HasSqlState(ex, ForeignKeyViolationState);

    public static bool IsUniqueViolation(Exception ex, string constraintName)
    {
        ArgumentNullException.ThrowIfNull(ex);
        for (Exception? current = ex; current is not null; current = current.InnerException)
        {
            var type = current.GetType();
            if (type.GetProperty("SqlState")?.GetValue(current) is UniqueViolationState
                && type.GetProperty("ConstraintName")?.GetValue(current) is string constraint
                && string.Equals(constraint, constraintName, StringComparison.Ordinal))
            {
                return true;
            }
        }

        return false;
    }

    private static bool HasSqlState(Exception ex, string targetState)
    {
        ArgumentNullException.ThrowIfNull(ex);
        for (Exception? current = ex; current is not null; current = current.InnerException)
        {
            if (current.GetType().GetProperty("SqlState")?.GetValue(current) is string sqlState
                && string.Equals(sqlState, targetState, StringComparison.Ordinal))
            {
                return true;
            }
        }

        return false;
    }
}
