namespace Jadded.Tests.Integration;

/// <summary>Every query behind a read endpoint must translate to SQL, which the in-memory provider never checks.</summary>
[Trait("Category", "Integration")]
public sealed class ReadEndpointTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    [PostgresFact]
    public async Task ReadEndpoints_AnswerOnARealDatabase()
    {
        using var client = fixture.Factory.CreateClient();
        var user = await fixture.Factory.RegisterAsync(client, "reader@jadded.test", "01544440000");
        var admin = await PostgresApiFactory.LoginAdminAsync(client);

        (string? Token, string[] Urls)[] calls =
        [
            (null, ["/health/ready", "/health/jobs", "/api/config/public", "/api/categories", "/api/geo/catalog", "/api/geo/active",
                "/api/listings", "/api/listings?search=a&minPrice=1&individualsOnly=true", "/api/listings?sort=newest&search=%D8%BA%D8%B3%D8%A7%D9%84%D8%A9", "/api/listings?sort=price_asc", "/api/listings?sort=price_desc", "/api/listings?hasVideo=true", "/api/subscriptions/plans"]),
            (user.AccessToken, ["/api/auth/me", "/api/listings/mine", "/api/listings/quota", "/api/favorites", "/api/blocks",
                "/api/subscriptions/me", "/api/subscriptions/payment-options"]),
            (admin.AccessToken, ["/api/admin/users/paged", "/api/admin/users/paged?search=a", "/api/admin/listings/paged?search=a",
                "/api/admin/listings/moderation/paged", "/api/admin/reports/paged", "/api/admin/categories/paged?search=a",
                "/api/admin/geo/governorates/paged?search=a", "/api/admin/payments/manual", "/api/admin/settings/payments",
                "/api/admin/subscriptions/plans", "/api/admin/feature-flags",
                "/api/admin/dashboard", "/api/admin/settings/alerts", "/api/admin/audit/actions",
                "/api/admin/audit/paged?actor=admin&entityType=user&from=2026-01-01&to=2026-12-31", "/api/admin/audit/export?actor=admin",
                "/api/admin/listings/paged?status=Deleted", "/api/admin/listings/paged?search=01012345678",
                "/api/admin/listings/export?search=a", "/api/admin/listings/moderation/export", "/api/admin/reports/export",
                "/api/admin/payments/manual/export", "/api/admin/users/export?search=a", "/api/admin/categories/export",
                "/api/admin/geo/governorates/export", "/api/admin/subscriptions/plans/export"]),
        ];

        var failures = new List<string>();
        foreach (var (token, urls) in calls)
        {
            foreach (var url in urls)
            {
                using var response = await PostgresApiFactory.GetAsync(client, url, token);
                if (!response.IsSuccessStatusCode)
                {
                    failures.Add($"{(int)response.StatusCode} {url}: {await response.Content.ReadAsStringAsync()}");
                }
            }
        }

        Assert.Empty(failures);
    }
}
