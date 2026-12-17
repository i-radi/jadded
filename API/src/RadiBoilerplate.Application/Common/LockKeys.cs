namespace RadiBoilerplate.Application.Common;

/// <summary>Centralized distributed lock key builders.</summary>
public static class LockKeys
{
    public static string Item(Guid itemId) => $"item:{itemId:D}";
    public static string ItemCode(string code) => $"item-code:{code.Trim().ToLowerInvariant()}";
    public static string Product(Guid productId) => $"product:{productId:D}";
    public static string ProductSku(string sku) => $"product-sku:{sku.Trim().ToLowerInvariant()}";
    public static string UserEmail(string email) => $"user-email:{email.Trim().ToLowerInvariant()}";
    public static string Job(string jobName) => $"job:{jobName}";
}
