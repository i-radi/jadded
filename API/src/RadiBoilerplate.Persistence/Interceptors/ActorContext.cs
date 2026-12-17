using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using RadiBoilerplate.Application.Common;

namespace RadiBoilerplate.Persistence.Interceptors;

public sealed class ActorContext(IHttpContextAccessor httpContextAccessor) : IActorContext
{
    public Guid? ActorId()
    {
        if (SystemActorScope.CurrentActorId is { } system)
        {
            return system;
        }

        var httpContext = httpContextAccessor.HttpContext;
        return httpContext?.RequestServices.GetService<ICurrentUser>()?.UserId;
    }
}
