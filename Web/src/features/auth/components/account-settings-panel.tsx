"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, BadgeCheck, Loader2, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useCurrentUser, useDeleteAccount } from "@/features/auth/hooks/use-auth";

export function AccountSettingsPanel() {
  const { data: user, isLoading } = useCurrentUser();
  const deleteMutation = useDeleteAccount();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="h-48 animate-pulse rounded-xl border border-border bg-muted/40" />
    );
  }

  if (!user) {
    return (
      <Alert>
        <AlertDescription>
          يرجى{" "}
          <Link href="/login" className="font-medium text-primary underline">
            تسجيل الدخول
          </Link>{" "}
          لإدارة حسابك.
        </AlertDescription>
      </Alert>
    );
  }

  const isMerchant = user.accountType === "Merchant";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{user.fullName}</CardTitle>
              <CardDescription>{user.email}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                {isMerchant ? "تاجر / معرض مستعمل" : "فرد — من بيت لبيت"}
              </Badge>
              {user.isVerifiedMerchant ? (
                <Badge className="gap-1">
                  <BadgeCheck className="size-3.5" />
                  تاجر موثّق
                </Badge>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            <strong className="text-foreground">رقم الموبايل / واتساب:</strong>{" "}
            <span dir="ltr">{user.phoneNumber || "غير مضاف"}</span>
          </p>
          {isMerchant && user.showroomName ? (
            <p>
              <strong className="text-foreground">اسم المعرض:</strong>{" "}
              {user.showroomName}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5" />
            <span>حذف الحساب نهائياً (Delete My Account)</span>
          </CardTitle>
          <CardDescription>
            عند حذف حسابك سيتم إخفاء جميع إعلاناتك فوراً وإزالة بياناتك الشخصية
            وإلغاء جميع الجلسات النشطة ولا يمكن التراجع عن هذا الإجراء.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!confirmOpen ? (
            <Button
              variant="destructive"
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 className="size-4" />
              حذف حسابي نهائياً
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
              >
                {deleteMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Trash2 className="size-4" />
                )}
                تأكيد الحذف النهائي
              </Button>
              <Button
                variant="outline"
                disabled={deleteMutation.isPending}
                onClick={() => setConfirmOpen(false)}
              >
                إلغاء
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
