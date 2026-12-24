using MediatR;
using Jadded.Application.Common.Bases;
using Jadded.Application.Features.Subscriptions;

namespace Jadded.Application.Features.AdminPayments;

public sealed record GetPaymentSettingsRequest : IRequest<Response<PaymentSettingsDto>>;

public sealed class GetPaymentSettingsHandler(PaymentOptionsReader options)
    : ResponseHandler, IRequestHandler<GetPaymentSettingsRequest, Response<PaymentSettingsDto>>
{
    public async Task<Response<PaymentSettingsDto>> Handle(GetPaymentSettingsRequest request, CancellationToken cancellationToken)
    {
        var manual = await options.GetManualSettingsAsync(cancellationToken);
        return Success(new PaymentSettingsDto(
            manual.InstaPayAddress,
            manual.InstaPayBeneficiary,
            manual.VodafoneCashNumber,
            manual.ReviewSlaTextAr,
            manual.ReviewSlaTextEn));
    }
}
