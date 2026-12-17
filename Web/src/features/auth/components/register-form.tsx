"use client";

import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { useRegister } from "@/features/auth/hooks/use-auth";
import {
  registerSchema,
  type RegisterFormValues,
} from "@/features/auth/schemas/auth-schemas";

export function RegisterForm() {
  const registerMutation = useRegister();

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phoneNumber: "",
      accountType: "Individual",
      showroomName: "",
      password: "",
      confirmPassword: "",
    },
  });

  const accountType = useWatch({
    control: form.control,
    name: "accountType",
  });

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    registerMutation.mutate(values, {
      onError: (error) => {
        const mappedToFields = applyServerValidationErrors(error, form.setError);
        if (!mappedToFields) {
          form.setError("root", {
            type: "server",
            message: getUserFriendlyErrorMessage(error),
          });
        }
      },
    });
  });

  const rootError = form.formState.errors.root?.message;

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">إنشاء حساب جديد</CardTitle>
        <CardDescription>
          سجّل الآن لبيع وشراء مستلزمات البيت بوضوح وشفافية.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="space-y-4">
          {rootError ? (
            <Alert variant="destructive">
              <AlertDescription>{rootError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="register-name">الاسم الكامل</Label>
            <Input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="مثال: أحمد محمد"
              aria-invalid={!!form.formState.errors.fullName}
              {...form.register("fullName")}
            />
            {form.formState.errors.fullName ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.fullName.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-email">البريد الإلكتروني</Label>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              aria-invalid={!!form.formState.errors.email}
              {...form.register("email")}
            />
            {form.formState.errors.email ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-phone">رقم الموبايل / واتساب</Label>
            <Input
              id="register-phone"
              type="tel"
              autoComplete="tel"
              dir="ltr"
              placeholder="01012345678"
              aria-invalid={!!form.formState.errors.phoneNumber}
              {...form.register("phoneNumber")}
            />
            {form.formState.errors.phoneNumber ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.phoneNumber.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label>نوع الحساب</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => form.setValue("accountType", "Individual")}
                className={`rounded-md border px-3 py-2 text-start text-xs font-medium transition-colors ${
                  accountType === "Individual"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                فرد — من بيت لبيت
              </button>
              <button
                type="button"
                onClick={() => form.setValue("accountType", "Merchant")}
                className={`rounded-md border px-3 py-2 text-start text-xs font-medium transition-colors ${
                  accountType === "Merchant"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                تاجر / معرض مستعمل
              </button>
            </div>
          </div>

          {accountType === "Merchant" ? (
            <div className="space-y-2">
              <Label htmlFor="register-showroom">اسم المعرض / النشاط</Label>
              <Input
                id="register-showroom"
                type="text"
                placeholder="مثال: معرض المعادي للأجهزة"
                aria-invalid={!!form.formState.errors.showroomName}
                {...form.register("showroomName")}
              />
              {form.formState.errors.showroomName ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.showroomName.message}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="register-password">كلمة المرور</Label>
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              placeholder="8 أحرف على الأقل، حرف كبير ورقم"
              aria-invalid={!!form.formState.errors.password}
              {...form.register("password")}
            />
            {form.formState.errors.password ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.password.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-confirm-password">تأكيد كلمة المرور</Label>
            <Input
              id="register-confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="أعد إدخال كلمة المرور"
              aria-invalid={!!form.formState.errors.confirmPassword}
              {...form.register("confirmPassword")}
            />
            {form.formState.errors.confirmPassword ? (
              <p className="text-start text-xs text-destructive">
                {form.formState.errors.confirmPassword.message}
              </p>
            ) : null}
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-4">
          <Button
            type="submit"
            className="w-full"
            disabled={registerMutation.isPending}
          >
            {registerMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <UserPlus className="size-4" />
            )}
            {registerMutation.isPending ? "جارٍ إنشاء الحساب..." : "إنشاء حساب"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            لديك حساب بالفعل؟{" "}
            <Link
              href="/login"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              تسجيل الدخول
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
