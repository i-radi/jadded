namespace RadiBoilerplate.Application.Common;

public static class DatabaseErrors
{
    public const string UniqueViolationState = "23505";
    public const string ForeignKeyViolationState = "23503";

    public static bool IsUniqueViolation(Exception ex) => HasSqlState(ex, UniqueViolationState);

    public static bool IsForeignKeyViolation(Exception ex) => HasSqlState(ex, ForeignKeyViolationState);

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
