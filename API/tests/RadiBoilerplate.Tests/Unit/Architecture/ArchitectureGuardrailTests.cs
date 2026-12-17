using System.Reflection;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using RadiBoilerplate.Api.Base;
using RadiBoilerplate.Application.Common.Bases;
using RadiBoilerplate.Domain.Commons;
using RadiBoilerplate.Infrastructure.Http;
using RadiBoilerplate.Persistence.Context;

namespace RadiBoilerplate.Tests.Unit.Architecture;

public sealed class ArchitectureGuardrailTests
{
    private static readonly Assembly DomainAssembly = typeof(BaseEntity<>).Assembly;
    private static readonly Assembly ApplicationAssembly = typeof(ResponseHandler).Assembly;
    private static readonly Assembly PersistenceAssembly = typeof(ApplicationDBContext).Assembly;
    private static readonly Assembly InfrastructureAssembly = typeof(ExternalHttpLoggingHandler).Assembly;
    private static readonly Assembly ApiAssembly = typeof(AppControllerBase).Assembly;

    [Fact]
    public void Domain_HasNoDependenciesOnOuterLayers()
    {
        var referenced = DomainAssembly.GetReferencedAssemblies().Select(a => a.Name).ToHashSet(StringComparer.Ordinal);
        Assert.DoesNotContain(ApplicationAssembly.GetName().Name, referenced);
        Assert.DoesNotContain(PersistenceAssembly.GetName().Name, referenced);
        Assert.DoesNotContain(InfrastructureAssembly.GetName().Name, referenced);
        Assert.DoesNotContain(ApiAssembly.GetName().Name, referenced);
    }

    [Fact]
    public void Application_HasNoDependenciesOnPersistenceInfrastructureOrApi()
    {
        var referenced = ApplicationAssembly.GetReferencedAssemblies().Select(a => a.Name).ToHashSet(StringComparer.Ordinal);
        Assert.DoesNotContain(PersistenceAssembly.GetName().Name, referenced);
        Assert.DoesNotContain(InfrastructureAssembly.GetName().Name, referenced);
        Assert.DoesNotContain(ApiAssembly.GetName().Name, referenced);
    }

    [Fact]
    public void Handlers_NeverUseQueryOrCommandSuffixes()
    {
        var handlerTypes = ApplicationAssembly.GetTypes()
            .Where(t => !t.IsAbstract && t.GetInterfaces().Any(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IRequestHandler<,>)))
            .ToList();

        Assert.NotEmpty(handlerTypes);
        foreach (var type in handlerTypes)
        {
            Assert.EndsWith("Handler", type.Name, StringComparison.Ordinal);
            Assert.DoesNotContain("QueryHandler", type.Name, StringComparison.Ordinal);
            Assert.DoesNotContain("CommandHandler", type.Name, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void Controllers_DeclareNoDtoOrEnumTypesInControllersNamespace()
    {
        var controllerNamespaceTypes = ApiAssembly.GetTypes()
            .Where(t => !t.IsNested && t.Namespace is not null && t.Namespace.StartsWith("RadiBoilerplate.Api.Controllers", StringComparison.Ordinal))
            .Where(t => !typeof(ControllerBase).IsAssignableFrom(t))
            .ToList();

        Assert.Empty(controllerNamespaceTypes);
    }

    [Fact]
    public void ApplicationAndApi_ConstructorsHaveNoOptionalNullDefaults()
    {
        var assemblies = new[] { ApplicationAssembly, PersistenceAssembly, InfrastructureAssembly };
        var offenders = new List<string>();

        foreach (var type in assemblies.SelectMany(a => a.GetTypes()).Where(t => t is { IsClass: true, IsAbstract: false }))
        {
            if (type.Namespace?.Contains(".Behaviors", StringComparison.Ordinal) == true
                || type.Name.EndsWith("Exception", StringComparison.Ordinal)
                || type.Name.StartsWith('<'))
            {
                continue;
            }

            foreach (var ctor in type.GetConstructors(BindingFlags.Public | BindingFlags.Instance))
            {
                foreach (var param in ctor.GetParameters())
                {
                    if (param.HasDefaultValue && param.DefaultValue is null && param.ParameterType.IsInterface)
                    {
                        offenders.Add($"{type.FullName}({param.ParameterType.Name} {param.Name} = null)");
                    }
                }
            }
        }

        Assert.Empty(offenders);
    }
}
