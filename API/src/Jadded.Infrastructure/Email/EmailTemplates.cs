using Jadded.Application.Notifications;

namespace Jadded.Infrastructure.Email;

internal static class EmailTemplates
{
    public static (string Subject, string Text) ForCode(EmailCodePurpose purpose, string code, int minutes = 10, string? language = null)
    {
        var isArabic = !string.IsNullOrWhiteSpace(language)
            && language.Trim().StartsWith("ar", StringComparison.OrdinalIgnoreCase);

        if (isArabic)
        {
            return purpose switch
            {
                EmailCodePurpose.PasswordReset => (
                    "إعادة تعيين كلمة المرور - Jadded",
                    $"رمز إعادة تعيين كلمة المرور الخاص بك هو {code}. هذا الرمز صالح لمدة {minutes} دقائق.\n\nإذا لم تطلب ذلك، يرجى تجاهل هذه الرسالة."),
                EmailCodePurpose.LoginOtp => (
                    "رمز التحقق لتسجيل الدخول - Jadded",
                    $"رمز تسجيل الدخول الخاص بك هو {code}. هذا الرمز صالح لمدة {minutes} دقائق."),
                _ => (
                    "تأكيد البريد الإلكتروني - Jadded",
                    $"رمز التحقق من بريدك الإلكتروني هو {code}. هذا الرمز صالح لمدة {minutes} دقائق."),
            };
        }

        return purpose switch
        {
            EmailCodePurpose.PasswordReset => (
                "Reset your Jadded password",
                $"Your password reset code is {code}. It expires in {minutes} minutes.\n\nIf you did not ask for this, ignore this email."),
            EmailCodePurpose.LoginOtp => (
                "Your Jadded sign-in code",
                $"Your verification code is {code}. It expires in {minutes} minutes."),
            _ => (
                "Verify your Jadded email",
                $"Your email verification code is {code}. It expires in {minutes} minutes."),
        };
    }
}
