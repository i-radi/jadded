using Jadded.Application.Common.Bases;
using Jadded.Domain.Commons;
using Jadded.Domain.Users;

namespace Jadded.Application.Features.Auth;

public static class UserProfileGuards
{
    public static Response<T>? RequirePhone<T>(ResponseHandler responses, User user)
    {
        ArgumentNullException.ThrowIfNull(responses);
        ArgumentNullException.ThrowIfNull(user);

        return string.IsNullOrWhiteSpace(user.PhoneNumber)
            ? responses.Forbidden<T>("Phone number is required to complete this action.", ApiErrorCodes.ProfilePhoneRequired)
            : null;
    }
}
