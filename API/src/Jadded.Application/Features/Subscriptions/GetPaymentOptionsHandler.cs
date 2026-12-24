using MediatR;
using Jadded.Application.Common.Bases;
using Jadded.Domain.Subscriptions;

namespace Jadded.Application.Features.Subscriptions;

public sealed record GetPaymentOptionsRequest : IRequest<Response<PaymentOptionsResponse>>;

public sealed class GetPaymentOptionsHandler(PaymentOptionsReader options)
    : ResponseHandler, IRequestHandler<GetPaymentOptionsRequest, Response<PaymentOptionsResponse>>
{
    public async Task<Response<PaymentOptionsResponse>> Handle(
        GetPaymentOptionsRequest request,
        CancellationToken cancellationToken)
    {
        var manual = await options.GetManualSettingsAsync(cancellationToken);
        var methods = new[] { SubscriptionPaymentMethods.InstaPay, SubscriptionPaymentMethods.VodafoneCash }
            .Where(manual.Accepts)
            .ToList();

        return Success(new PaymentOptionsResponse(
            options.OnlineProviders(),
            new ManualPaymentOptionsDto(
                methods,
                manual.InstaPayAddress,
                manual.InstaPayBeneficiary,
                manual.VodafoneCashNumber,
                manual.ReviewSlaTextAr,
                manual.ReviewSlaTextEn)));
    }
}
