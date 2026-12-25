"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, MessageCircle, Store } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AvatarUploader } from "@/features/auth/components/avatar-uploader";
import { MerchantSwitchDialog } from "@/features/auth/components/merchant-switch-dialog";
import {
  useCurrentUser,
  useSaveProfile,
} from "@/features/auth/hooks/use-auth";
import {
  createCompleteProfileSchema,
  type CompleteProfileFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { useI18n } from "@/hooks/use-i18n";
import { isAppError } from "@/lib/errors/app-error";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { normalizeEgyptianMobile } from "@/lib/utils/phone";
import type { AuthUser } from "@/types/common";

interface EditProfileFormProps {
  /** The WhatsApp dialog, composed by the page (another feature). */
  renderPhoneVerification?: (controls: {
    phoneNumber: string;
    onVerified: () => void;
    onClose: () => void;
  }) => ReactNode;
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p className="text-start text-xs text-destructive">{message}</p>
  ) : null;
}

function ProfileFields({
  user,
  renderPhoneVerification,
}: EditProfileFormProps & { user: AuthUser }) {
  const { lang, t } = useI18n();
  const saveMutation = useSaveProfile();
  const schema = useMemo(() => createCompleteProfileSchema(t), [t]);
  const wasMerchant = user.accountType === "Merchant";

  const form = useForm<CompleteProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: user.fullName,
      phoneNumber: user.phoneNumber ?? "",
      accountType: wasMerchant ? "Merchant" : "Individual",
      showroomName: user.showroomName ?? "",
    },
  });
  const accountType = useWatch({ control: form.control, name: "accountType" });
  const phone = useWatch({ control: form.control, name: "phoneNumber" });

  const [pendingSwitch, setPendingSwitch] =
    useState<CompleteProfileFormValues | null>(null);
  const [saved, setSaved] = useState(false);
  const [verifyPhone, setVerifyPhone] = useState<string | null>(null);

  const phoneChanged =
    normalizeEgyptianMobile(phone) !==
    normalizeEgyptianMobile(user.phoneNumber ?? "");

  const save = (values: CompleteProfileFormValues) => {
    form.clearErrors("root");
    setSaved(false);
    saveMutation.mutate(values, {
      onSuccess: (updated) => {
        setSaved(true);
        form.reset({
          ...values,
          phoneNumber: updated.phoneNumber ?? values.phoneNumber,
        });
      },
      onError: (error) => {
        if (isAppError(error) && error.apiCode === "PHONE_ALREADY_IN_USE") {
          form.setError(
            "phoneNumber",
            { type: "server", message: getUserFriendlyErrorMessage(error, lang) },
            { shouldFocus: true }
          );
          return;
        }
        if (!applyServerValidationErrors(error, form.setError)) {
          form.setError("root", {
            type: "server",
            message: getUserFriendlyErrorMessage(error, lang),
          });
        }
      },
    });
  };

  const onSubmit = form.handleSubmit((values) => {
    if (values.accountType === "Merchant" && !wasMerchant) {
      setPendingSwitch(values);
      return;
    }
    save(values);
  });

  const { errors } = form.formState;
  const offerVerification =
    saved && !!user.phoneNumber && user.isPhoneVerified !== true;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>{t("profile.editTitle")}</span>
          <Badge variant="secondary">
            {wasMerchant ? t("auth.merchant") : t("auth.individual")}
          </Badge>
        </CardTitle>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="space-y-4 text-sm">
          <AvatarUploader name={user.fullName} avatarUrl={user.avatarUrl} />

          {errors.root?.message ? (
            <Alert variant="destructive">
              <AlertDescription>{errors.root.message}</AlertDescription>
            </Alert>
          ) : null}
          {saved ? (
            <Alert>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>{t("profile.saved")}</span>
                {offerVerification && renderPhoneVerification ? (
                  <Button
                    variant="outline"
                    className="min-h-11"
                    onClick={() => setVerifyPhone(user.phoneNumber ?? null)}
                  >
                    <MessageCircle className="size-4" />
                    {t("account.verifyPhoneBtn")}
                  </Button>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="edit-name">{t("auth.fullName")}</Label>
            <Input
              id="edit-name"
              autoComplete="name"
              className="h-11"
              aria-invalid={!!errors.fullName}
              {...form.register("fullName")}
            />
            <FieldError message={errors.fullName?.message} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-phone">{t("auth.phone")}</Label>
            <Input
              id="edit-phone"
              type="tel"
              autoComplete="tel"
              dir="ltr"
              className="h-11"
              aria-invalid={!!errors.phoneNumber}
              {...form.register("phoneNumber")}
            />
            <FieldError message={errors.phoneNumber?.message} />
            {phoneChanged && user.isPhoneVerified === true ? (
              <p role="status" className="text-xs text-warning">
                {t("profile.phoneChangeWarning")}
              </p>
            ) : null}
          </div>

          {accountType === "Merchant" ? (
            <div className="space-y-2">
              <Label htmlFor="edit-showroom">{t("auth.showroomName")}</Label>
              <Input
                id="edit-showroom"
                className="h-11"
                aria-invalid={!!errors.showroomName}
                {...form.register("showroomName")}
              />
              <FieldError message={errors.showroomName?.message} />
            </div>
          ) : null}

          {!wasMerchant ? (
            <Button
              variant="outline"
              className="min-h-11 whitespace-normal"
              onClick={() =>
                form.setValue(
                  "accountType",
                  accountType === "Merchant" ? "Individual" : "Merchant"
                )
              }
            >
              <Store className="size-4" />
              {accountType === "Merchant"
                ? t("profile.stayIndividual")
                : t("profile.becomeMerchant")}
            </Button>
          ) : null}
        </CardContent>
        <CardFooter className="flex flex-wrap gap-3">
          <Button
            type="submit"
            className="min-h-11"
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            {saveMutation.isPending ? t("auth.savingProfile") : t("common.save")}
          </Button>
          <Link
            href="/account"
            className={buttonVariants({
              variant: "ghost",
              className: "min-h-11",
            })}
          >
            {t("account.pageTitle")}
          </Link>
        </CardFooter>
      </form>

      {pendingSwitch ? (
        <MerchantSwitchDialog
          onCancel={() => setPendingSwitch(null)}
          onConfirm={() => {
            setPendingSwitch(null);
            save(pendingSwitch);
          }}
        />
      ) : null}

      {verifyPhone && renderPhoneVerification
        ? renderPhoneVerification({
            phoneNumber: verifyPhone,
            onClose: () => setVerifyPhone(null),
            onVerified: () => {
              setVerifyPhone(null);
              saveMutation.refreshUser();
            },
          })
        : null}
    </Card>
  );
}

export function EditProfileForm(props: EditProfileFormProps) {
  const { data: user, isLoading } = useCurrentUser();
  const { t } = useI18n();

  if (isLoading) {
    return (
      <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/40" />
    );
  }
  if (!user) {
    return (
      <Alert>
        <AlertDescription>
          <Link
            href="/login?redirect=%2Faccount%2Fedit"
            className="font-medium text-primary underline"
          >
            {t("account.signInPrompt")}
          </Link>
        </AlertDescription>
      </Alert>
    );
  }
  return <ProfileFields key={user.id} user={user} {...props} />;
}
