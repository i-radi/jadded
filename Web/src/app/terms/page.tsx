import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function TermsPage() {
  return (
    <section className="container mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">
            الشروط والأحكام — جَدِّد (Terms & Conditions)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-7 text-muted-foreground">
          <p>
            تعمل منصة <strong>جَدِّد (Jadded)</strong> كوسيط عرض وتواصل فقط بين
            البائعين والمشترين لمستلزمات البيت والأجهزة المنزلية داخل جمهورية مصر
            العربية، ولا تتدخل في عمليات الدفع أو الشحن أو المعاينة بين الطرفين.
          </p>
          <p>
            يلتزم البائع بوصف الحالة الحقيقية للجهاز (بما في ذلك أي عيوب) ورفع صور
            حقيقية، وتحتفظ الإدارة بحق تعديل أو رفض أو إخفاء أي إعلان مخالف أو
            تحويل الحسابات التجارية المخفية إلى حساب «تاجر».
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
