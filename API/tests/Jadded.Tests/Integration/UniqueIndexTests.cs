using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common.Interfaces;

namespace Jadded.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class UniqueIndexTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    private const string InsertUser =
        "insert into public.users (id, full_name, email, password_hash, phone_number) values ($1, 'U', $2, '', $3)";

    private PostgresTestDatabase Database => fixture.Database;

    [PostgresFact]
    public async Task ActiveUsers_HaveUniqueEmailAndPhone_AndSoftDeleteFreesBoth()
    {
        var first = Guid.NewGuid();
        await Database.ExecuteAsync(InsertUser, first, "unique@jadded.test", "+201500000001");

        Assert.Equal("ux_users_email_active", await Database.ViolationAsync(InsertUser, Guid.NewGuid(), "UNIQUE@jadded.test", "+201500000002"));
        Assert.Equal("ux_users_phone_active", await Database.ViolationAsync(InsertUser, Guid.NewGuid(), "other@jadded.test", "+201500000001"));

        await Database.ExecuteAsync("update public.users set is_deleted = true where id = $1", first);

        Assert.Null(await Database.ViolationAsync(InsertUser, Guid.NewGuid(), "unique@jadded.test", "+201500000001"));
    }

    [PostgresFact]
    public async Task ExternalLogins_Favorites_AndBlocks_CannotBeStoredTwice()
    {
        var (user, other, listing) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        await Database.ExecuteAsync(InsertUser, user, "keys@jadded.test", "+201500000010");
        await Database.ExecuteAsync(InsertUser, other, "keys2@jadded.test", "+201500000011");
        await Database.ExecuteAsync(
            """
            insert into public.listings (id, seller_id, category_id, governorate_id, district_id, title, description, price_egp, condition)
            select $1, $2, c.id, d.governorate_id, d.id, 'Sofa', 'A sofa', 100, 'UsedGood'
            from (select id from public.categories limit 1) c, (select id, governorate_id from public.districts limit 1) d
            """,
            listing, other);

        const string Login = "insert into public.user_external_logins (id, user_id, provider, provider_subject) values ($1, $2, 'google', $3)";
        const string Favorite = "insert into public.listing_favorites (user_id, listing_id) values ($1, $2)";
        const string Block = "insert into public.user_blocks (blocker_id, blocked_id) values ($1, $2)";
        await Database.ExecuteAsync(Login, Guid.NewGuid(), user, "subject-1");
        await Database.ExecuteAsync(Favorite, user, listing);
        await Database.ExecuteAsync(Block, user, other);

        Assert.Equal("ux_user_external_logins_provider_subject_active", await Database.ViolationAsync(Login, Guid.NewGuid(), other, "subject-1"));
        Assert.Equal("ux_user_external_logins_user_provider_active", await Database.ViolationAsync(Login, Guid.NewGuid(), user, "subject-2"));
        Assert.Equal("listing_favorites_pkey", await Database.ViolationAsync(Favorite, user, listing));
        Assert.Equal("user_blocks_pkey", await Database.ViolationAsync(Block, user, other));
    }

    [PostgresFact]
    public async Task PaymentReference_IsUniqueWhilePendingOrApproved_IgnoringCase_AndFreeAfterRejection()
    {
        var user = Guid.NewGuid();
        var subscription = Guid.NewGuid();
        await Database.ExecuteAsync(InsertUser, user, "pay@jadded.test", "+201500000020");
        await Database.ExecuteAsync(
            """
            insert into public.user_subscriptions (id, user_id, plan_id, starts_at, ends_at)
            values ($1, $2, '40000000-0000-0000-0000-000000000002', now(), now() + interval '30 days')
            """,
            subscription, user);

        const string Proof =
            """
            insert into public.manual_payment_proofs
                (id, user_id, subscription_id, plan_id, method, amount_egp, reference_number, screenshot_storage_key, screenshot_url, status)
            values ($1, $2, $3, '40000000-0000-0000-0000-000000000002', 'InstaPay', 150, $4, 'k', 'u', $5)
            """;
        var first = Guid.NewGuid();
        await Database.ExecuteAsync(Proof, first, user, subscription, "REF-abc", "Pending");

        Assert.Equal("ux_manual_payment_proofs_reference", await Database.ViolationAsync(Proof, Guid.NewGuid(), user, subscription, "ref-ABC", "Pending"));
        await Database.ExecuteAsync("update public.manual_payment_proofs set status = 'Approved' where id = $1", first);
        Assert.Equal("ux_manual_payment_proofs_reference", await Database.ViolationAsync(Proof, Guid.NewGuid(), user, subscription, "Ref-Abc", "Pending"));
        await Database.ExecuteAsync("update public.manual_payment_proofs set status = 'Rejected' where id = $1", first);
        Assert.Null(await Database.ViolationAsync(Proof, Guid.NewGuid(), user, subscription, "REF-ABC", "Pending"));
    }

    [PostgresFact]
    public async Task TwoRegistrationsWithOnePhone_AtTheSameMoment_OneWinsAndOneIsTold()
    {
        using var client = fixture.Factory.CreateClient();
        for (var round = 0; round < 5; round++)
        {
            var phone = $"0151111000{round}";
            var responses = await Task.WhenAll(
                client.PostAsJsonAsync("/api/auth/register", PostgresApiFactory.Registration($"race-a{round}@jadded.test", phone)),
                client.PostAsJsonAsync("/api/auth/register", PostgresApiFactory.Registration($"race-b{round}@jadded.test", phone)));

            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
            var refused = Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict);
            Assert.Contains("PHONE_ALREADY_IN_USE", await refused.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        }
    }

    [PostgresFact]
    public async Task Throttle_UnderParallelCalls_AllowsExactlyTheThreshold()
    {
        var throttle = fixture.Factory.Services.GetRequiredService<IAuthThrottle>();

        var results = await Task.WhenAll(
            Enumerable.Range(0, 30).Select(_ => throttle.ReserveAsync("it-scope", "it-subject", "203.0.113.5")));

        Assert.Equal(Jadded.Persistence.Security.AuthThrottleStore.PairThreshold, results.Count(wait => wait is null));
        Assert.All(results.Where(wait => wait is not null), wait => Assert.True(wait > TimeSpan.Zero));

        await throttle.ResetAsync("it-scope", "it-subject", "203.0.113.5");
        Assert.Null(await throttle.ReserveAsync("it-scope", "it-subject", "203.0.113.5"));
    }

    [PostgresFact]
    public async Task Refresh_InParallelRotatesOnce_AndLaterReuseSignsEverySessionOut()
    {
        using var client = fixture.Factory.CreateClient();
        var session = await fixture.Factory.RegisterAsync(client, "refresh@jadded.test", "01522220000");
        var body = new { refreshToken = session.RefreshToken };

        var responses = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => client.PostAsJsonAsync("/api/auth/refresh", body)));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        Assert.Equal(4, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));

        // Outside the grace window the same token proves theft.
        await Database.ExecuteAsync(
            "update public.refresh_tokens set revoked_at = revoked_at - interval '1 hour' where user_id = $1 and revoked_at is not null",
            session.UserId);
        using var reuse = await client.PostAsJsonAsync("/api/auth/refresh", body);

        Assert.Equal(HttpStatusCode.Unauthorized, reuse.StatusCode);
        Assert.Equal(0, await Database.ScalarAsync<int>(
            "select count(*) from public.refresh_tokens where user_id = $1 and revoked_at is null", session.UserId));
        Assert.Equal(1, await Database.ScalarAsync<int>(
            "select count(*) from public.audit_log where action = 'REFRESH_TOKEN_REUSE' and actor_id = $1", session.UserId));
    }
}
