using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Jadded.Domain.Commons;

namespace Jadded.Api.Http;

/// <summary>Video uploads an instance accepts at once: its temporary files live in memory on Cloud Run.</summary>
public sealed class VideoUploadSlots : IDisposable
{
    public const int Count = 2;

    private readonly SemaphoreSlim _slots = new(Count, Count);

    public bool TryEnter() => _slots.Wait(0);

    public void Leave() => _slots.Release();

    public void Dispose() => _slots.Dispose();
}

/// <summary>
/// Runs before the request body is read, so a refused upload costs no memory (STORY-038).
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class VideoUploadGateAttribute : Attribute, IAsyncResourceFilter
{
    public const int MaxRequestBytes = 31 * 1024 * 1024;

    public async Task OnResourceExecutionAsync(ResourceExecutingContext context, ResourceExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        if (context.HttpContext.Request.ContentLength > MaxRequestBytes)
        {
            context.Result = Refuse(context, StatusCodes.Status413PayloadTooLarge, ApiErrorCodes.VideoTooLarge, "The video is too large.");
            return;
        }

        var slots = context.HttpContext.RequestServices.GetRequiredService<VideoUploadSlots>();
        if (!slots.TryEnter())
        {
            context.Result = Refuse(
                context,
                StatusCodes.Status503ServiceUnavailable,
                ApiErrorCodes.VideoUploadBusy,
                "Other videos are being uploaded. Try again in a moment.");
            return;
        }

        try
        {
            await next();
        }
        finally
        {
            slots.Leave();
        }
    }

    private static ObjectResult Refuse(ResourceExecutingContext context, int status, string code, string message) =>
        new(ApiErrorResponse.Create(code, message, requestId: context.HttpContext.TraceIdentifier)) { StatusCode = status };
}
