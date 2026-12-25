import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PrivacyPage() {
  return (
    <section className="container mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">
            سياسة الخصوصية — جَدِّد (Privacy Policy)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-7 text-muted-foreground">
          <p>
            نجمع فقط البيانات اللازمة لتشغيل حسابك والتواصل الموثوق بين البائع
            والمشتري (الاسم، البريد الإلكتروني، رقم الموبايل/واتساب، ونوع الحساب).
          </p>
          <p>
            لا يظهر رقم هاتفك أو رابط واتساب للزوار غير المسجلين. يمكنك حذف حسابك
            وإزالة بياناتك الشخصية بالكامل في أي وقت من صفحة إعدادات الحساب.
          </p>
          <p>
            لو وصلت لنا من إعلان أو رابط حملة، بنحفظ في متصفحك لمدة 90 يوم بيانات
            الحملة (UTM) واسم الموقع اللي جيت منه وأول صفحة فتحتها، وبنربطها
            بحسابك لو سجّلت. ده بيحصل حتى لو رفضت أدوات القياس.
          </p>
          <p>
            أدوات Google Analytics وMeta Pixel وMicrosoft Clarity مش بتشتغل غير
            بعد موافقتك، وبتقيس زياراتك للصفحات واستخدامك للموقع، ومنها تسجيلات
            لشكل الجلسة في Clarity. مش بنبعت لها اسمك أو بريدك أو رقمك. تقدر تغيّر
            اختيارك في أي وقت من رابط «اختيارات الخصوصية» أسفل الصفحة؛ البيانات
            اللي اتبعتت قبل كده بتفضل عند الشركات دي.
          </p>
          <p>
            لو حصل خطأ في الموقع، بنبعت تقرير تقني لخدمة Sentry علشان نصلحه، من
            غير كوكيز أو تسجيل للجلسة أو اسمك أو بريدك أو رقمك، وده بيحصل حتى لو
            رفضت أدوات القياس.
          </p>
          <div dir="ltr" lang="en" className="space-y-3 border-t border-border pt-3 text-start">
            <p>
              If you arrive from an ad or campaign link, we keep the campaign (UTM)
              values, the referring site and the first page you opened in your
              browser for 90 days, and attach them to your account if you sign up.
              This happens even if you decline measurement tools.
            </p>
            <p>
              Google Analytics, Meta Pixel and Microsoft Clarity run only after you
              accept. They measure page visits and how the site is used, including
              Clarity session replays. We do not send them your name, email or
              phone number. You can change your choice at any time with the
              &quot;Privacy choices&quot; link in the footer; data already sent stays
              with those companies.
            </p>
            <p>
              If something breaks, we send a technical error report to Sentry so
              we can fix it, with no cookies, session replay, name, email or
              phone number. This happens even if you decline measurement tools.
            </p>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
