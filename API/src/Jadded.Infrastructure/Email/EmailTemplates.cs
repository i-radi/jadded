using System.Net;
using Jadded.Application.Notifications;

namespace Jadded.Infrastructure.Email;

internal static class EmailTemplates
{
    public static (string Subject, string Text) ForCode(EmailCodePurpose purpose, string code, int minutes = 10, string? language = null)
    {
        var (subject, text, _) = ForCodeWithHtml(purpose, code, minutes, language);
        return (subject, text);
    }

    public static (string Subject, string Text, string Html) ForCodeWithHtml(EmailCodePurpose purpose, string code, int minutes = 10, string? language = null)
    {
        var isArabic = string.IsNullOrWhiteSpace(language)
            || language.Trim().StartsWith("ar", StringComparison.OrdinalIgnoreCase);

        var encodedCode = WebUtility.HtmlEncode(code);

        if (isArabic)
        {
            var (subject, heading, body, text) = purpose switch
            {
                EmailCodePurpose.PasswordReset => (
                    "إعادة تعيين كلمة المرور - Jadded",
                    "إعادة تعيين كلمة المرور",
                    $"رمز إعادة تعيين كلمة المرور الخاص بك هو <strong>{encodedCode}</strong>. هذا الرمز صالح لمدة {minutes} دقائق. إذا لم تطلب ذلك، يرجى تجاهل هذه الرسالة.",
                    $"رمز إعادة تعيين كلمة المرور الخاص بك هو {code}. هذا الرمز صالح لمدة {minutes} دقائق.\n\nإذا لم تطلب ذلك، يرجى تجاهل هذه الرسالة."),
                EmailCodePurpose.LoginOtp => (
                    "رمز التحقق لتسجيل الدخول - Jadded",
                    "رمز تسجيل الدخول",
                    $"رمز تسجيل الدخول الخاص بك هو <strong>{encodedCode}</strong>. هذا الرمز صالح لمدة {minutes} دقائق.",
                    $"رمز تسجيل الدخول الخاص بك هو {code}. هذا الرمز صالح لمدة {minutes} دقائق."),
                _ => (
                    "تأكيد البريد الإلكتروني - Jadded",
                    "تأكيد البريد الإلكتروني",
                    $"رمز التحقق من بريدك الإلكتروني هو <strong>{encodedCode}</strong>. هذا الرمز صالح لمدة {minutes} دقائق. يرجى إدخال هذا الرمز لإكمال إنشاء حسابك في جَدِّد.",
                    $"رمز التحقق من بريدك الإلكتروني هو {code}. هذا الرمز صالح لمدة {minutes} دقائق."),
            };

            return (subject, text, BuildHtml("ar", "rtl", heading, encodedCode, body));
        }

        var (enSubject, enHeading, enBody, enText) = purpose switch
        {
            EmailCodePurpose.PasswordReset => (
                "Reset your Jadded password",
                "Reset your password",
                $"Your password reset code is <strong>{encodedCode}</strong>. It expires in {minutes} minutes. If you did not ask for this, ignore this email.",
                $"Your password reset code is {code}. It expires in {minutes} minutes.\n\nIf you did not ask for this, ignore this email."),
            EmailCodePurpose.LoginOtp => (
                "Your Jadded sign-in code",
                "Your sign-in code",
                $"Your verification code is <strong>{encodedCode}</strong>. It expires in {minutes} minutes.",
                $"Your verification code is {code}. It expires in {minutes} minutes."),
            _ => (
                "Verify your Jadded email",
                "Verify your email",
                $"Your email verification code is <strong>{encodedCode}</strong>. It expires in {minutes} minutes. Enter this code to complete your Jadded registration.",
                $"Your email verification code is {code}. It expires in {minutes} minutes."),
        };

        return (enSubject, enText, BuildHtml("en", "ltr", enHeading, encodedCode, enBody));
    }

    private static string BuildHtml(string lang, string dir, string heading, string encodedCode, string bodyHtml) =>
        $"""
        <!DOCTYPE html>
        <html lang="{lang}" dir="{dir}">
        <head><meta charset="utf-8" /></head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#f8fafc; color:#0f172a; padding:24px; direction:{dir};">
          <div style="max-width:520px; margin:0 auto; background:#ffffff; border-radius:12px; padding:28px; border:1px solid #e2e8f0;">
            <h2 style="margin:0 0 12px; font-size:20px; color:#0f172a;">{WebUtility.HtmlEncode(heading)}</h2>
            <p style="margin:0 0 20px; font-size:15px; line-height:1.6; color:#334155;">{bodyHtml}</p>
            <div style="background:#f1f5f9; border-radius:8px; padding:16px; text-align:center; font-size:28px; font-weight:700; letter-spacing:6px; color:#0f172a;">{encodedCode}</div>
          </div>
        </body>
        </html>
        """;
}
