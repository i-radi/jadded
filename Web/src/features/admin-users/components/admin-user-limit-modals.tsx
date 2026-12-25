"use client";

import { useMemo, type FormEventHandler, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, X } from "lucide-react";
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
import { useI18n } from "@/hooks/use-i18n";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import {
  createMakeIndividualSchema,
  createRemoveListingLimitSchema,
  createSetListingLimitSchema,
  maxLimitDate,
  toDateInputValue,
  toLimitUntil,
} from "@/features/admin-users/schemas/listing-limit-schemas";
import type {
  AdminUser,
  SetListingLimitBody,
} from "@/features/admin-users/types";
import { formatDate } from "@/lib/i18n/format";

const TEXTAREA_CLASSES =
  "flex min-h-[88px] w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

interface ModalProps<T> {
  user: AdminUser;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (value: T) => Promise<unknown>;
}

function ActionModal({
  title,
  description,
  confirmLabel,
  error,
  isPending,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  error?: string;
  isPending: boolean;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-action-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle id="account-action-title">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("account.cancel")}
          >
            <X className="size-4" />
          </Button>
        </CardHeader>
        <form onSubmit={onSubmit} noValidate>
          <CardContent className="space-y-4 text-start">
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            {children}
          </CardContent>
          <CardFooter className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={onClose}
            >
              {t("account.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {isPending ? t("adminUsers.saving") : confirmLabel}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-destructive">{message}</p> : null;
}

export function SetListingLimitModal({
  user,
  isPending,
  onClose,
  onConfirm,
}: ModalProps<SetListingLimitBody>) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createSetListingLimitSchema(t), [t]);
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      limit: user.listingLimitOverride?.toString() ?? "",
      until: user.listingLimitOverrideUntil
        ? toDateInputValue(new Date(user.listingLimitOverrideUntil))
        : "",
      reason: "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await onConfirm({
        limit: Number(values.limit),
        until: toLimitUntil(values.until),
        reason: values.reason,
      });
      onClose();
    } catch (error) {
      if (!applyServerValidationErrors(error, form.setError)) {
        form.setError("root", {
          message: getUserFriendlyErrorMessage(error, lang),
        });
      }
    }
  });

  return (
    <ActionModal
      title={t("adminUsers.setLimitAction")}
      description={`${user.fullName} (${user.email}) — ${t("adminUsers.setLimitDesc")}`}
      confirmLabel={t("adminUsers.setLimitConfirm")}
      error={errors.root?.message}
      isPending={isPending}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <dl className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/20 p-3 text-xs">
        <div>
          <dt className="text-muted-foreground">{t("adminUsers.currentOverride")}</dt>
          <dd className="font-semibold">
            {user.listingLimitOverride != null
              ? `${user.listingLimitOverride} (${
                  user.listingLimitOverrideUntil
                    ? formatDate(user.listingLimitOverrideUntil, lang)
                    : "—"
                })`
              : t("adminUsers.noOverride")}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("adminUsers.effectiveLimit")}</dt>
          <dd className="font-semibold">
            {user.effectiveListingLimit === null
              ? t("adminUsers.unlimited")
              : (user.effectiveListingLimit ?? "—")}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("adminUsers.usedSlots")}</dt>
          <dd className="font-semibold">{user.usedListingSlots ?? "—"}</dd>
        </div>
      </dl>
      <div className="space-y-2">
        <Label htmlFor="limit-value">{t("adminUsers.limitLabel")}</Label>
        <Input
          id="limit-value"
          type="number"
          min={1}
          max={50}
          dir="ltr"
          aria-invalid={!!errors.limit}
          {...form.register("limit")}
        />
        <FieldError message={errors.limit?.message} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="limit-until">{t("adminUsers.limitUntilLabel")}</Label>
        <Input
          id="limit-until"
          type="date"
          min={toDateInputValue(new Date())}
          max={maxLimitDate()}
          aria-invalid={!!errors.until}
          {...form.register("until")}
        />
        <FieldError message={errors.until?.message} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="limit-reason">{t("adminUsers.reasonLabel")}</Label>
        <textarea
          id="limit-reason"
          className={TEXTAREA_CLASSES}
          aria-invalid={!!errors.reason}
          {...form.register("reason")}
        />
        <FieldError message={errors.reason?.message} />
      </div>
    </ActionModal>
  );
}

/** A confirmation with one reason box; optional or required per schema. */
function ReasonModal({
  user,
  isPending,
  onClose,
  onConfirm,
  schema,
  title,
  description,
  label,
  confirmLabel,
}: ModalProps<string> & {
  schema: ReturnType<typeof createMakeIndividualSchema>;
  title: string;
  description: string;
  label: string;
  confirmLabel: string;
}) {
  const { lang } = useI18n();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await onConfirm(values.reason);
      onClose();
    } catch (error) {
      if (!applyServerValidationErrors(error, form.setError)) {
        form.setError("root", {
          message: getUserFriendlyErrorMessage(error, lang),
        });
      }
    }
  });

  return (
    <ActionModal
      title={title}
      description={`${user.fullName} (${user.email}) — ${description}`}
      confirmLabel={confirmLabel}
      error={errors.root?.message}
      isPending={isPending}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <div className="space-y-2">
        <Label htmlFor="account-reason">{label}</Label>
        <textarea
          id="account-reason"
          className={TEXTAREA_CLASSES}
          aria-invalid={!!errors.reason}
          {...form.register("reason")}
        />
        <FieldError message={errors.reason?.message} />
      </div>
    </ActionModal>
  );
}

export function RemoveListingLimitModal(
  props: ModalProps<string | undefined>
) {
  const { t } = useI18n();
  const schema = useMemo(() => createRemoveListingLimitSchema(t), [t]);
  return (
    <ReasonModal
      {...props}
      onConfirm={(reason) => props.onConfirm(reason || undefined)}
      schema={schema}
      title={t("adminUsers.removeLimitAction")}
      description={t("adminUsers.removeLimitDesc")}
      label={t("adminUsers.reasonOptionalLabel")}
      confirmLabel={t("adminUsers.removeLimitConfirm")}
    />
  );
}

export function DeleteUserAccountModal(props: ModalProps<string>) {
  const { t } = useI18n();
  const schema = useMemo(() => createMakeIndividualSchema(t), [t]);
  return (
    <ReasonModal
      {...props}
      schema={schema}
      title={t("adminUsers.deleteAccountAction")}
      description={t("adminUsers.deleteAccountDesc")}
      label={t("adminUsers.reasonLabel")}
      confirmLabel={t("adminUsers.deleteAccountConfirm")}
    />
  );
}

export function MakeIndividualModal(props: ModalProps<string>) {
  const { t } = useI18n();
  const schema = useMemo(() => createMakeIndividualSchema(t), [t]);
  return (
    <ReasonModal
      {...props}
      schema={schema}
      title={t("adminUsers.makeIndividualAction")}
      description={t("adminUsers.makeIndividualDesc")}
      label={t("adminUsers.reasonLabel")}
      confirmLabel={t("adminUsers.makeIndividualConfirm")}
    />
  );
}

export function VerifyPhoneModal(props: ModalProps<string>) {
  const { t } = useI18n();
  const schema = useMemo(() => createMakeIndividualSchema(t), [t]);
  return (
    <ReasonModal
      {...props}
      schema={schema}
      title={t("adminUsers.verifyPhoneAction")}
      description={t("adminUsers.verifyPhoneDesc")}
      label={t("adminUsers.reasonLabel")}
      confirmLabel={t("adminUsers.verifyPhoneAction")}
    />
  );
}

export function ClearPhoneModal(props: ModalProps<string>) {
  const { t } = useI18n();
  const schema = useMemo(() => createMakeIndividualSchema(t), [t]);
  return (
    <ReasonModal
      {...props}
      schema={schema}
      title={t("adminUsers.clearPhoneAction")}
      description={t("adminUsers.clearPhoneDesc")}
      label={t("adminUsers.reasonLabel")}
      confirmLabel={t("adminUsers.clearPhoneAction")}
    />
  );
}

export function MakeMerchantModal({
  user,
  isPending,
  onClose,
  onConfirm,
}: Omit<ModalProps<void>, "onConfirm"> & { onConfirm: () => Promise<unknown> }) {
  const { lang, t } = useI18n();
  const form = useForm();
  const onSubmit = form.handleSubmit(async () => {
    try {
      await onConfirm();
      onClose();
    } catch (error) {
      form.setError("root", {
        message: getUserFriendlyErrorMessage(error, lang),
      });
    }
  });

  return (
    <ActionModal
      title={t("adminUsers.makeMerchantTitle")}
      description={`${user.fullName} (${user.email})`}
      confirmLabel={t("adminUsers.makeMerchantConfirm")}
      error={form.formState.errors.root?.message}
      isPending={isPending}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <p className="text-sm">{t("adminUsers.makeMerchantDesc")}</p>
    </ActionModal>
  );
}
