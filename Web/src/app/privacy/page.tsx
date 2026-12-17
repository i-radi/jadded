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
        </CardContent>
      </Card>
    </section>
  );
}
