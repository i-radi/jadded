import { ShieldAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function SafetyPage() {
  return (
    <section className="container mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <ShieldAlert className="size-6 text-warning" />
            <span>نصائح الأمان والمعاينة — جَدِّد (Safety Tips)</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-7 text-muted-foreground">
          <ul className="list-disc space-y-2 ps-5">
            <li>عاين الجهاز وجرّبه بنفسك على أرض الواقع قبل دفع أي مبلغ.</li>
            <li>لا تحوّل أي عربون أونلاين أو عبر محافظ إلكترونية قبل المعاينة.</li>
            <li>تأكد من مطابقة الجهاز للصور ودرجة الحالة المذكورة في الإعلان.</li>
            <li>أبلغ فوراً عن أي إعلان بسعر وهمي أو بيانات غير مطابقة.</li>
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
