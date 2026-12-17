using System.Reflection;
using Hangfire;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using RadiBoilerplate.Api.Controllers;
using RadiBoilerplate.Application.Common.Interfaces;
using RadiBoilerplate.BackgroundJobs;

namespace RadiBoilerplate.Tests.Unit.Security;

public sealed class BackgroundJobsAndControllerAuthTests
{
    [Fact]
    public void AddBackgroundJobs_WhenDisabled_SkipsHangfireServerAndClient_ButRegistersWorkDispatcher()
    {
        var services = new ServiceCollection();

        services.AddBackgroundJobs(_ => null, jobsEnabled: false);

        Assert.Contains(services, d => d.ServiceType == typeof(IBackgroundWorkDispatcher));
        Assert.DoesNotContain(services, d => d.ServiceType == typeof(JobStorage));
        Assert.DoesNotContain(services, d => d.ServiceType == typeof(IBackgroundJobClient));
        Assert.DoesNotContain(services, d =>
            d.ServiceType == typeof(IHostedService) &&
            string.Equals(d.ImplementationType?.Name, "HangfireJobScheduler", StringComparison.Ordinal));
        Assert.Single(services, d => d.ServiceType == typeof(IHostedService));
    }

    [Fact]
    public void AddBackgroundJobs_WhenEnabled_RegistersHangfireServerAndClient()
    {
        var services = new ServiceCollection();

        services.AddBackgroundJobs(_ => null, jobsEnabled: true);

        Assert.Contains(services, d => d.ServiceType == typeof(IBackgroundWorkDispatcher));
        Assert.Contains(services, d => d.ServiceType == typeof(JobStorage));
        Assert.Contains(services, d => d.ServiceType == typeof(IBackgroundJobClient));
        Assert.Contains(services, d =>
            d.ServiceType == typeof(IHostedService) &&
            string.Equals(d.ImplementationType?.Name, "HangfireJobScheduler", StringComparison.Ordinal));
        Assert.True(services.Count(d => d.ServiceType == typeof(IHostedService)) >= 3);
    }

    [Fact]
    public void ItemsController_RequiresAuthorizationOnWrites_AndAllowsAnonymousReads()
    {
        var controllerType = typeof(ItemsController);

        Assert.NotNull(controllerType.GetMethod(nameof(ItemsController.List))?.GetCustomAttribute<AllowAnonymousAttribute>());
        Assert.NotNull(controllerType.GetMethod(nameof(ItemsController.GetById))?.GetCustomAttribute<AllowAnonymousAttribute>());

        Assert.NotNull(controllerType.GetMethod(nameof(ItemsController.Create))?.GetCustomAttribute<AuthorizeAttribute>());
        Assert.NotNull(controllerType.GetMethod(nameof(ItemsController.Update))?.GetCustomAttribute<AuthorizeAttribute>());
        Assert.NotNull(controllerType.GetMethod(nameof(ItemsController.Delete))?.GetCustomAttribute<AuthorizeAttribute>());
    }
}
