using System.Net;
using System.Security.Cryptography;
using System.Text;
using MediatR;
using Microsoft.Extensions.Options;
using Jadded.Application.Common;
using Jadded.Application.Common.Bases;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Application.Features.Jobs;

/// <summary>Settings of the external job trigger, bound from the <c>Jobs</c> section.</summary>
public sealed class JobTriggerOptions
{
    public const string SectionName = "Jobs";
    public const string SecretHeader = "X-Jobs-Secret";
    public const int MinSecretLength = 32;

    public string TriggerSecret { get; set; } = string.Empty;
}

public sealed record ScheduledJobResult(string Job, bool Succeeded);

public sealed record RunScheduledJobsResponse(IReadOnlyList<ScheduledJobResult> Ran);

/// <summary>Runs every recurring job once. A failing job does not stop the others.</summary>
public interface IScheduledJobRunner
{
    Task<IReadOnlyList<ScheduledJobResult>> RunAllAsync(CancellationToken cancellationToken);
}

public sealed record RunScheduledJobsRequest : IRequest<Response<RunScheduledJobsResponse>>;

public sealed class RunScheduledJobsHandler(
    IScheduledJobRunner runner,
    IRequestHeaderAccessor headers,
    IOptions<JobTriggerOptions> options)
    : ResponseHandler, IRequestHandler<RunScheduledJobsRequest, Response<RunScheduledJobsResponse>>
{
    public async Task<Response<RunScheduledJobsResponse>> Handle(
        RunScheduledJobsRequest request,
        CancellationToken cancellationToken)
    {
        var secret = options.Value.TriggerSecret;
        if (string.IsNullOrWhiteSpace(secret) || secret.Length < JobTriggerOptions.MinSecretLength)
        {
            return NotFound<RunScheduledJobsResponse>("Resource not found.");
        }

        if (!Matches(headers.GetHeader(JobTriggerOptions.SecretHeader), secret))
        {
            return Unauthorized<RunScheduledJobsResponse>("Authentication required.");
        }

        var results = await runner.RunAllAsync(cancellationToken);

        // A non-2xx answer is what makes the external scheduler retry and alert.
        return results.All(r => r.Succeeded)
            ? Success(new RunScheduledJobsResponse(results))
            : new Response<RunScheduledJobsResponse>
            {
                StatusCode = HttpStatusCode.InternalServerError,
                Succeeded = false,
                ErrorCode = ApiErrorCodes.InternalError,
                Message = "One or more scheduled jobs failed.",
            };
    }

    // Hashing first gives equal-length inputs, so the comparison time does not depend on the secret.
    private static bool Matches(string? provided, string secret) =>
        CryptographicOperations.FixedTimeEquals(
            SHA256.HashData(Encoding.UTF8.GetBytes(provided ?? string.Empty)),
            SHA256.HashData(Encoding.UTF8.GetBytes(secret)));
}
