using System.Net;

namespace RadiBoilerplate.Application.Common.Bases;

/// <summary>The outcome of a response, readable without knowing the type of its data.</summary>
public interface IResponseOutcome
{
    HttpStatusCode StatusCode { get; }
    bool Succeeded { get; }
    string? Message { get; }
    string? ErrorCode { get; }
    object? ErrorDetails { get; }
}

public class Response<T> : IResponseOutcome
{
    public Response()
    {
    }

    public Response(T data)
    {
        Succeeded = true;
        Data = data;
        StatusCode = HttpStatusCode.OK;
    }

    public Response(T data, string? message)
    {
        Succeeded = true;
        Message = message;
        Data = data;
        StatusCode = HttpStatusCode.OK;
    }

    public Response(string message)
    {
        Succeeded = false;
        Message = message;
        StatusCode = HttpStatusCode.BadRequest;
    }

    public Response(string message, bool succeeded)
    {
        Succeeded = succeeded;
        Message = message;
        StatusCode = succeeded ? HttpStatusCode.OK : HttpStatusCode.BadRequest;
    }

    public HttpStatusCode StatusCode { get; set; } = HttpStatusCode.OK;
    public bool Succeeded { get; set; }
    public string? Message { get; set; }
    public string? ErrorCode { get; set; }
    public List<string>? Errors { get; set; }
    public object? ErrorDetails { get; set; }
    public T? Data { get; set; }
    public int? RetryAfter { get; set; }
}
