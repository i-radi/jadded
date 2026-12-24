namespace Jadded.Application.Common;

/// <summary>
/// Where the public website lives. Shared links (for example the WhatsApp contact message) always
/// point at <c>{BaseUrl}/listings/{id}</c>. Configured through <c>PublicWeb:BaseUrl</c>.
/// </summary>
public sealed class PublicWebOptions
{
    public const string SectionName = "PublicWeb";
    public const string DefaultBaseUrl = "https://jadded.eg";

    public string BaseUrl { get; set; } = DefaultBaseUrl;

    public string ListingUrl(Guid listingId)
    {
        var root = string.IsNullOrWhiteSpace(BaseUrl) ? DefaultBaseUrl : BaseUrl.Trim();
        return $"{root.TrimEnd('/')}/listings/{listingId}";
    }
}
