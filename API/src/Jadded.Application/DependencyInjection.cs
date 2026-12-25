using System.Reflection;
using FluentValidation;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Jadded.Application.Common;
using Jadded.Application.Common.Behaviors;
using Jadded.Application.Common.Interfaces;
using Jadded.Application.Features.AdminAlerts;
using Jadded.Application.Features.Auth;
using Jadded.Application.Features.Files;
using Jadded.Application.Features.Listings;
using Jadded.Application.Features.Subscriptions;

namespace Jadded.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        var assembly = Assembly.GetExecutingAssembly();

        services.AddMediatR(cfg =>
        {
            cfg.RegisterServicesFromAssembly(assembly);
            cfg.AddOpenBehavior(typeof(ValidationBehavior<,>));
            cfg.AddOpenBehavior(typeof(DistributedLockBehavior<,>));
            cfg.AddOpenBehavior(typeof(IdempotencyBehavior<,>));
            cfg.AddOpenBehavior(typeof(TransactionalBehavior<,>));
        });

        services.AddValidatorsFromAssembly(assembly);
        services.AddScoped<IdempotencyCompletion>();
        services.AddScoped<IPostCommitActions, PostCommitActions>();
        services.AddScoped<EmailOtpService>();
        services.AddScoped<PasswordChangedNotifier>();
        services.AddScoped<FilePurgeProcessor>();
        services.AddScoped<Features.Listings.VideoPurgeProcessor>();
        services.AddScoped<SocialLoginService>();
        services.AddScoped<AccountDeletionService>();
        services.AddScoped<CsvExporter>();
        services.AddScoped<Jadded.Application.Features.Listings.ThumbnailBackfillProcessor>();
        services.AddScoped<PendingWorkDigestProcessor>();
        services.AddScoped<ISellerQuotaProvider, DefaultSellerQuotaProvider>();
        services.AddScoped<IListingNotificationDispatcher, ListingNotificationDispatcher>();
        services.AddScoped<IEffectivePlanResolver, EffectivePlanResolver>();
        services.AddScoped<ISubscriptionActivator, SubscriptionActivator>();
        services.AddScoped<ISubscriptionNotificationDispatcher, SubscriptionNotificationDispatcher>();
        services.AddScoped<PaymentOptionsReader>();
        services.AddScoped<WhatsappOtpService>();

        return services;
    }
}
