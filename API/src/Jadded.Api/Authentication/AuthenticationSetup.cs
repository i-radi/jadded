using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Jadded.Api.Http;
using Jadded.Application.Common;
using Jadded.Application.Common.Interfaces;
using Jadded.Domain.Commons;

namespace Jadded.Api.Authentication;

internal static class AuthenticationSetup
{
    public static IServiceCollection AddAppAuthentication(this IServiceCollection services, IConfiguration configuration)
    {
        var section = configuration.GetSection(AuthOptions.SectionName);
        services.Configure<AuthOptions>(section);

        var auth = section.Get<AuthOptions>() ?? new AuthOptions();
        var keyBytes = Encoding.UTF8.GetBytes(auth.SigningKey);

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.MapInboundClaims = false;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = auth.Issuer,
                    ValidateAudience = true,
                    ValidAudience = auth.Audience,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(keyBytes),
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30),
                    NameClaimType = "sub",
                    RoleClaimType = "role",
                };

                options.Events = new JwtBearerEvents
                {
                    OnTokenValidated = async context =>
                    {
                        var principal = context.Principal;
                        if (!Guid.TryParse(principal?.FindFirst("sub")?.Value, out var userId))
                        {
                            context.Fail("The token has no valid subject.");
                            return;
                        }

                        Guid? sessionId = Guid.TryParse(principal!.FindFirst("sid")?.Value, out var sid) ? sid : null;
                        var check = context.HttpContext.RequestServices.GetRequiredService<IAccessTokenStateCheck>();
                        var state = await check.CheckAsync(userId, sessionId, context.HttpContext.RequestAborted);
                        if (state == AccessTokenState.Banned)
                        {
                            context.HttpContext.Items["Auth:Banned"] = true;
                            context.Fail("This account has been banned.");
                        }
                        else if (state != AccessTokenState.Active)
                        {
                            context.Fail("The session has ended.");
                        }
                    },
                    OnChallenge = async context =>
                    {
                        context.HandleResponse();
                        if (context.HttpContext.Items.ContainsKey("Auth:Banned"))
                        {
                            context.Response.StatusCode = StatusCodes.Status403Forbidden;
                            await context.Response.WriteAsJsonAsync(
                                ApiErrorResponse.Create(
                                    ApiErrorCodes.UserBanned,
                                    "This account has been banned.",
                                    requestId: context.HttpContext.TraceIdentifier));
                            return;
                        }

                        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        await context.Response.WriteAsJsonAsync(
                            ApiErrorResponse.Create(
                                ApiErrorCodes.Unauthorized,
                                "Authentication required",
                                requestId: context.HttpContext.TraceIdentifier));
                    },
                    OnForbidden = async context =>
                    {
                        context.Response.StatusCode = StatusCodes.Status403Forbidden;
                        await context.Response.WriteAsJsonAsync(
                            ApiErrorResponse.Create(
                                ApiErrorCodes.Forbidden,
                                "You do not have permission to perform this action",
                                requestId: context.HttpContext.TraceIdentifier));
                    },
                };
            });

        services.AddAuthorization();
        return services;
    }
}

internal sealed class CurrentUser(IHttpContextAccessor httpContextAccessor) : ICurrentUser
{
    private ClaimsPrincipal? Principal => httpContextAccessor.HttpContext?.User;

    public Guid Id
    {
        get
        {
            var raw = Principal?.FindFirstValue("sub")
                      ?? Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
            return Guid.TryParse(raw, out var id) ? id : Guid.Empty;
        }
    }

    public string Email => Principal?.FindFirstValue("email") ?? Principal?.FindFirstValue(ClaimTypes.Email) ?? string.Empty;

    public string Role => Principal?.FindFirstValue("role") ?? Principal?.FindFirstValue(ClaimTypes.Role) ?? string.Empty;

    public Guid? SessionId =>
        Guid.TryParse(Principal?.FindFirstValue("sid"), out var sid) ? sid : null;

    public string? IpAddress => httpContextAccessor.HttpContext?.Connection.RemoteIpAddress?.ToString();

    public string? DeviceId => Header("X-Device-Id");

    public string? DeviceInfo => Header("X-Device-Info");

    private string? Header(string name)
    {
        var value = httpContextAccessor.HttpContext?.Request.Headers[name].FirstOrDefault()?.Trim();
        if (string.IsNullOrEmpty(value))
        {
            return null;
        }

        return value.Length > 200 ? value[..200] : value;
    }
}
