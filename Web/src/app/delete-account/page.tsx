import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";

export default function DeleteAccountInfoPage() {
  return (
    <section className="container mx-auto max-w-2xl space-y-6 px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">
            حذف الحساب — جَدِّد (Delete Your Jadded Account)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-7 text-muted-foreground">
          <p>
            يمكنك حذف حسابك نهائياً في أي وقت من داخل تطبيق جَدِّد (الموبايل أو
            الويب). عند تأكيد الحذف:
          </p>
          <ul className="list-disc space-y-1 ps-5">
            <li>يتم إخفاء جميع إعلاناتك النشطة وقيد المراجعة فوراً.</li>
            <li>يتم إزالة بياناتك الشخصية (الاسم، البريد، رقم الهاتف، اسم المعرض).</li>
            <li>يتم إلغاء جميع جلسات الدخول النشطة فوراً.</li>
          </ul>
          <div className="pt-2">
            <Link href="/account" className={buttonVariants()}>
              الانتقال إلى إعدادات حذف الحساب
            </Link>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
