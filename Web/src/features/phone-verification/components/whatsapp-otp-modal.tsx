"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2,
  Loader2,
  MessageCircle,
  RefreshCw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { isAppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import {
  useSendWhatsAppOtp,
  useVerifyWhatsAppOtp,
} from "@/features/phone-verification/hooks/use-phone-verification";
import {
  createWhatsAppOtpSchema,
  resolveResendSeconds,
  sanitizeOtpInput,
  type WhatsAppOtpFormValues,
} from "@/features/phone-verification/schemas/otp-schema";

interface WhatsAppOtpModalProps {
  /** Profile phone shown to the user (the server always sends to the profile phone). */
  phoneNumber?: string | null;
  onClose: () => void;
  /** Called once the phone is verified (or the server says it already was). */
  onVerified: () => void;
}

export function WhatsAppOtpModal({
  phoneNumber,
  onClose,
  onVerified,
}: WhatsAppOtpModalProps) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createWhatsAppOtpSchema(t), [t]);
  const sendMutation = useSendWhatsAppOtp();
  const verifyMutation = useVerifyWhatsAppOtp();

  const [step, setStep] = useState<"send" | "code">("send");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsPhone, setNeedsPhone] = useState(false);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const form = useForm<WhatsAppOtpFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { code: "" },
  });
  const codeRegister = form.register("code");

  const handleSend = () => {
    setErrorMsg(null);
    setNeedsPhone(false);
    sendMutation.mutate(undefined, {
      onSuccess: (data) => {
        setStep("code");
        setCooldownSeconds(resolveResendSeconds(data?.resendAfterSeconds));
        toast.success(t("toast.whatsappCodeSent"));
      },
      onError: (error) => {
        if (isAppError(error)) {
          if (error.apiCode === "PHONE_ALREADY_VERIFIED") {
            onVerified();
            return;
          }
          if (
            error.apiCode === "OTP_RATE_LIMITED" ||
            error.code === "RATE_LIMITED"
          ) {
            // A code was already sent recently — let the user enter it.
            setStep("code");
            setCooldownSeconds(resolveResendSeconds(error.retryAfterSeconds));
          }
          if (error.apiCode === "PROFILE_PHONE_REQUIRED") {
            setNeedsPhone(true);
          }
        }
        setErrorMsg(getUserFriendlyErrorMessage(error, lang));
      },
    });
  };

  const onSubmit = form.handleSubmit((values) => {
    setErrorMsg(null);
    verifyMutation.mutate(values.code, {
      onSuccess: () => {
        toast.success(t("toast.phoneVerified"));
        onVerified();
      },
      onError: (error) => {
        if (isAppError(error) && error.apiCode === "PHONE_ALREADY_VERIFIED") {
          onVerified();
          return;
        }
        setErrorMsg(getUserFriendlyErrorMessage(error, lang));
      },
    });
  });

  const isBusy = sendMutation.isPending || verifyMutation.isPending;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-otp-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle
              id="whatsapp-otp-title"
              className="flex items-center gap-2"
            >
              <MessageCircle className="size-5 text-primary" />
              <span>{t("phoneVerify.title")}</span>
            </CardTitle>
            <CardDescription>{t("phoneVerify.desc")}</CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={isBusy}
            aria-label={t("common.close")}
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        <form onSubmit={onSubmit} noValidate>
          <CardContent className="space-y-4 text-start">
            {errorMsg ? (
              <Alert variant="destructive">
                <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                  <span>{errorMsg}</span>
                  {needsPhone ? (
                    <Link
                      href="/complete-profile"
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      {t("phoneVerify.addPhoneCta")}
                    </Link>
                  ) : null}
                </AlertDescription>
              </Alert>
            ) : null}

            {phoneNumber ? (
              <div className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                {t("phoneVerify.numberLabel")}{" "}
                <span className="font-medium text-foreground" dir="ltr">
                  {phoneNumber}
                </span>
              </div>
            ) : null}

            {step === "code" ? (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  {t("phoneVerify.codeSent")}
                </p>
                <Label htmlFor="whatsapp-otp-code">{t("auth.otpCode")}</Label>
                <Input
                  id="whatsapp-otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  dir="ltr"
                  placeholder={t("auth.otpPlaceholder")}
                  className="text-center font-mono text-lg tracking-[0.4em]"
                  aria-invalid={!!form.formState.errors.code}
                  {...codeRegister}
                  onChange={(event) => {
                    event.target.value = sanitizeOtpInput(event.target.value);
                    void codeRegister.onChange(event);
                  }}
                />
                {form.formState.errors.code ? (
                  <p className="text-start text-xs text-destructive">
                    {form.formState.errors.code.message}
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>

          <CardFooter className="flex flex-col gap-3">
            {step === "send" ? (
              <Button
                type="button"
                className="w-full"
                disabled={isBusy}
                onClick={handleSend}
              >
                {sendMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <MessageCircle className="size-4" />
                )}
                {sendMutation.isPending
                  ? t("phoneVerify.sending")
                  : t("phoneVerify.sendBtn")}
              </Button>
            ) : (
              <>
                <Button type="submit" className="w-full" disabled={isBusy}>
                  {verifyMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  {verifyMutation.isPending
                    ? t("auth.verifying")
                    : t("phoneVerify.verifyBtn")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={cooldownSeconds > 0 || isBusy}
                  onClick={handleSend}
                >
                  {sendMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RefreshCw className="size-4" />
                  )}
                  {sendMutation.isPending
                    ? t("auth.resendingCode")
                    : cooldownSeconds > 0
                      ? t("auth.resendCountdown").replace(
                          "{seconds}",
                          String(cooldownSeconds)
                        )
                      : t("auth.resendCode")}
                </Button>
              </>
            )}
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
