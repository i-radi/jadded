using Refit;

namespace RadiBoilerplate.Infrastructure.Http;

public sealed class DynamicOriginHandler : DelegatingHandler
{
    public const string TargetUriPropertyName = "TargetUri";
    public static readonly HttpRequestOptionsKey<Uri> TargetUriOptionKey = new(TargetUriPropertyName);

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (request.Options.TryGetValue(TargetUriOptionKey, out var targetUri) && targetUri is not null)
        {
            request.RequestUri = targetUri;
        }

        return base.SendAsync(request, cancellationToken);
    }
}

public interface ITwilioVerifyRefitApi
{
    [Post("/v2/Services/{serviceSid}/{actionPath}")]
    Task<HttpResponseMessage> PostVerificationAsync(
        string serviceSid,
        string actionPath,
        [Header("Authorization")] string authorization,
        [Body(BodySerializationMethod.UrlEncoded)] Dictionary<string, string> form,
        CancellationToken ct = default);
}

public interface IExpoPushRefitApi
{
    [Post("/{**path}")]
    Task<HttpResponseMessage> SendPushBatchAsync(
        string path,
        [Body] object payload,
        CancellationToken ct = default);
}

public interface IMetaWhatsappRefitApi
{
    [Post("/{apiVersion}/{phoneNumberId}/messages")]
    Task<HttpResponseMessage> SendMessageAsync(
        string apiVersion,
        string phoneNumberId,
        [Header("Authorization")] string authorization,
        [Body] object payload,
        CancellationToken ct = default);
}

public interface IOpenRouterRefitApi
{
    [Post("/api/v1/chat/completions")]
    [Headers("X-Title: RadiBoilerplate")]
    Task<HttpResponseMessage> ChatCompletionsAsync(
        [Header("Authorization")] string authorization,
        [Body] Dictionary<string, object?> payload,
        CancellationToken ct = default);
}

public interface IFrankfurterRefitApi
{
    [Get("/v2/rates")]
    Task<HttpResponseMessage> GetRatesAsync(
        [AliasAs("base")] string baseCurrency,
        [AliasAs("quotes")] string quotes,
        CancellationToken ct = default);
}

public interface IJwksRefitApi
{
    [Get("/")]
    Task<string> GetDocumentAsync(
        [Property(DynamicOriginHandler.TargetUriPropertyName)] Uri targetUri,
        CancellationToken ct = default);
}
