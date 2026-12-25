"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2,
  CreditCard,
  ImagePlus,
  Landmark,
  Loader2,
  X,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { cn } from "@/lib/utils/cn";
import {
  isHttpUrl,
  isSafeMediaUrl,
  resolveApiMediaUrl,
} from "@/lib/utils/media-url";
import { useI18n } from "@/hooks/use-i18n";
import {
  useCheckout,
  usePaymentOptions,
  useSubmitManualProof,
  useUploadProofScreenshot,
} from "@/features/subscriptions/hooks/use-subscriptions";
import {
  createManualProofSchema,
  type ManualProofFormValues,
} from "@/features/subscriptions/schemas/manual-proof-schema";
import type {
  ManualPaymentMethod,
  ManualPaymentOptions,
  SubscriptionPlan,
} from "@/features/subscriptions/types";
import {
  formatEgp,
  getPlanName,
  validateProofFile,
} from "@/features/subscriptions/utils/subscription-utils";

type PaymentTab = "online" | "manual";

interface PaymentDialogProps {
  plan: SubscriptionPlan;
  onClose: () => void;
}

function ReceiverRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span dir="auto" className="font-mono font-medium text-foreground">
        {value}
      </span>
    </div>
  );
}

function OnlinePayment({
  plan,
  providers,
}: {
  plan: SubscriptionPlan;
  providers: string[];
}) {
  const { lang, t } = useI18n();
  const checkoutMutation = useCheckout();
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  if (providers.length === 0) {
    return (
      <Alert>
        <AlertDescription>{t("payment.onlineUnavailable")}</AlertDescription>
      </Alert>
    );
  }

  const isBusy = checkoutMutation.isPending || redirecting;

  const handlePay = (provider: string) => {
    setError(null);
    checkoutMutation.mutate(
      { planCode: plan.code, provider },
      {
        onSuccess: (data) => {
          if (!isHttpUrl(data.checkoutUrl)) {
            setError(t("payment.invalidCheckoutUrl"));
            return;
          }
          setRedirecting(true);
          window.location.assign(data.checkoutUrl);
        },
        onError: (err) => setError(getUserFriendlyErrorMessage(err, lang)),
      }
    );
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("payment.onlineDesc")}</p>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-2">
        {providers.map((provider) => (
          <Button
            key={provider}
            type="button"
            disabled={isBusy}
            onClick={() => handlePay(provider)}
          >
            {isBusy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CreditCard className="size-4" />
            )}
            {redirecting
              ? t("payment.redirecting")
              : t("payment.payWith").replace("{provider}", provider)}
          </Button>
        ))}
      </div>
    </div>
  );
}

function ManualTransfer({
  plan,
  manual,
  onSubmitted,
}: {
  plan: SubscriptionPlan;
  manual: ManualPaymentOptions;
  onSubmitted: () => void;
}) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createManualProofSchema(t), [t]);
  const uploadMutation = useUploadProofScreenshot();
  const submitMutation = useSubmitManualProof();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const form = useForm<ManualProofFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      method: manual.methods[0] ?? "InstaPay",
      referenceNumber: "",
      screenshotStorageKey: "",
      screenshotUrl: "",
    },
  });

  const method = useWatch({ control: form.control, name: "method" });
  const screenshotUrl = useWatch({
    control: form.control,
    name: "screenshotUrl",
  });

  if (manual.methods.length === 0) {
    return (
      <Alert>
        <AlertDescription>{t("payment.manualUnavailable")}</AlertDescription>
      </Alert>
    );
  }

  const methodLabel = (value: ManualPaymentMethod) =>
    value === "InstaPay"
      ? t("payment.methodInstaPay")
      : t("payment.methodVodafoneCash");

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    const problem = validateProofFile(file);
    if (problem) {
      setUploadError(
        problem === "invalidType"
          ? t("err.invalidFileType")
          : t("err.fileTooLarge")
      );
      return;
    }
    uploadMutation.mutate(file, {
      onSuccess: (uploaded) => {
        form.setValue("screenshotStorageKey", uploaded.storageKey, {
          shouldValidate: true,
        });
        form.setValue("screenshotUrl", uploaded.url, { shouldValidate: true });
      },
      onError: (err) => setUploadError(getUserFriendlyErrorMessage(err, lang)),
      onSettled: () => {
        if (fileInputRef.current) fileInputRef.current.value = "";
      },
    });
  };

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    submitMutation.mutate(
      {
        planCode: plan.code,
        method: values.method,
        referenceNumber: values.referenceNumber.trim(),
        screenshotStorageKey: values.screenshotStorageKey,
        screenshotUrl: values.screenshotUrl,
      },
      {
        onSuccess: () => onSubmitted(),
        onError: (err) => {
          const mapped = applyServerValidationErrors(err, form.setError);
          if (!mapped) {
            form.setError("root", {
              type: "server",
              message: getUserFriendlyErrorMessage(err, lang),
            });
          }
        },
      }
    );
  });

  const rootError = form.formState.errors.root?.message;
  const screenshotError =
    uploadError ?? form.formState.errors.screenshotStorageKey?.message;
  const previewUrl = isSafeMediaUrl(screenshotUrl)
    ? resolveApiMediaUrl(screenshotUrl)
    : null;
  const slaText =
    lang === "ar" ? manual.reviewSlaTextAr : manual.reviewSlaTextEn;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {rootError ? (
        <Alert variant="destructive">
          <AlertDescription>{rootError}</AlertDescription>
        </Alert>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          {t("payment.methodLabel")}
        </legend>
        <div className="flex flex-wrap gap-2">
          {manual.methods.map((value) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
                method === value
                  ? "border-primary bg-primary/5 text-foreground"
                  : "border-border bg-card hover:bg-muted"
              )}
            >
              <input
                type="radio"
                value={value}
                className="size-4 accent-primary"
                {...form.register("method")}
              />
              <span>{methodLabel(value)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
        <p className="text-sm font-medium text-foreground">
          {t("payment.transferTo").replace(
            "{amount}",
            formatEgp(plan.monthlyPriceEgp, lang)
          )}
        </p>
        {method === "InstaPay" ? (
          <>
            <ReceiverRow
              label={t("payment.instaPayAddress")}
              value={manual.instaPayAddress}
            />
            {manual.instaPayBeneficiary ? (
              <ReceiverRow
                label={t("payment.beneficiary")}
                value={manual.instaPayBeneficiary}
              />
            ) : null}
          </>
        ) : (
          <ReceiverRow
            label={t("payment.vodafoneNumber")}
            value={manual.vodafoneCashNumber}
          />
        )}
        {slaText ? (
          <p className="text-xs text-muted-foreground">
            {t("payment.slaLabel")}{" "}
            <span className="font-medium text-foreground">{slaText}</span>
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="proof-screenshot">{t("payment.screenshotLabel")}</Label>
        <input
          id="proof-screenshot"
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={uploadMutation.isPending}
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <div className="flex flex-wrap items-center gap-3">
          {previewUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element -- Dynamic proxy/object-URL proof image */
            <img
              src={previewUrl}
              alt={t("payment.screenshotAlt")}
              className="size-20 rounded-md border border-border object-cover"
            />
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploadMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ImagePlus className="size-4" />
            )}
            {uploadMutation.isPending
              ? t("payment.uploading")
              : previewUrl
                ? t("payment.replaceScreenshot")
                : t("payment.chooseScreenshot")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("payment.screenshotHint")}
        </p>
        {screenshotError ? (
          <p className="text-start text-xs text-destructive">
            {screenshotError}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="proof-reference">{t("payment.referenceLabel")}</Label>
        <Input
          id="proof-reference"
          dir="ltr"
          maxLength={64}
          autoComplete="off"
          placeholder={t("payment.referencePlaceholder")}
          aria-invalid={!!form.formState.errors.referenceNumber}
          {...form.register("referenceNumber")}
        />
        {form.formState.errors.referenceNumber ? (
          <p className="text-start text-xs text-destructive">
            {form.formState.errors.referenceNumber.message}
          </p>
        ) : null}
      </div>

      <Button
        type="submit"
        className="w-full"
        disabled={submitMutation.isPending || uploadMutation.isPending}
      >
        {submitMutation.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : null}
        {submitMutation.isPending
          ? t("payment.submitting")
          : t("payment.submitProof")}
      </Button>
    </form>
  );
}

export function PaymentDialog({ plan, onClose }: PaymentDialogProps) {
  const { lang, t } = useI18n();
  const optionsQuery = usePaymentOptions();
  const [tab, setTab] = useState<PaymentTab | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const options = optionsQuery.data;
  const hasOnline = (options?.onlineProviders.length ?? 0) > 0;
  const activeTab: PaymentTab = tab ?? (hasOnline ? "online" : "manual");
  const slaText = options
    ? lang === "ar"
      ? options.manual.reviewSlaTextAr
      : options.manual.reviewSlaTextEn
    : "";

  const tabs: { value: PaymentTab; label: string; icon: typeof CreditCard }[] =
    [
      { value: "online", label: t("payment.tabOnline"), icon: CreditCard },
      { value: "manual", label: t("payment.tabManual"), icon: Landmark },
    ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-dialog-title"
    >
      <Card className="max-h-full w-full max-w-lg overflow-y-auto border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle id="payment-dialog-title">
              {t("payment.title").replace("{plan}", getPlanName(plan, lang))}
            </CardTitle>
            <CardDescription>
              {t("payment.amountDue")}:{" "}
              <span className="font-semibold text-foreground">
                {formatEgp(plan.monthlyPriceEgp, lang)} {t("payment.egp")}
              </span>
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        <CardContent className="space-y-4 text-start">
          {submitted ? (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto size-10 text-success" />
              <div className="space-y-1">
                <p className="text-lg font-semibold">
                  {t("payment.successTitle")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("payment.successDesc")}
                </p>
                {slaText ? (
                  <p className="text-sm text-muted-foreground">
                    {t("payment.slaLabel")}{" "}
                    <span className="font-medium text-foreground">
                      {slaText}
                    </span>
                  </p>
                ) : null}
              </div>
              <Link href="/subscription" className={buttonVariants({})}>
                {t("payment.goToSubscription")}
              </Link>
            </div>
          ) : optionsQuery.isLoading ? (
            <div className="h-40 animate-pulse rounded-lg bg-muted/40" />
          ) : optionsQuery.isError || !options ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {optionsQuery.error
                    ? getUserFriendlyErrorMessage(optionsQuery.error, lang)
                    : t("payment.loadOptionsError")}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => optionsQuery.refetch()}
                >
                  {t("subscription.retryPaymentCta")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div
                role="tablist"
                className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
              >
                {tabs.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === value}
                    onClick={() => setTab(value)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-md px-3 py-1.5 max-md:min-h-11 text-sm font-medium transition-colors",
                      activeTab === value
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="size-4" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {activeTab === "online" ? (
                <OnlinePayment plan={plan} providers={options.onlineProviders} />
              ) : (
                <ManualTransfer
                  plan={plan}
                  manual={options.manual}
                  onSubmitted={() => setSubmitted(true)}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
