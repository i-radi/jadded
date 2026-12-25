"use client";

import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, ShieldAlert, ShieldCheck, UserCog, X } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import {
  createBanUserSchema,
  createUnbanUserSchema,
  createUpdateRoleSchema,
  type BanUserFormValues,
  type UnbanUserFormValues,
  type UpdateRoleFormValues,
} from "@/features/admin-users/schemas/governance-schemas";
import type { AdminUser } from "@/features/admin-users/types";

const TEXTAREA_CLASSES =
  "flex min-h-[88px] w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

interface BanUserModalProps {
  user: AdminUser;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export function BanUserModal({
  user,
  isPending,
  onClose,
  onConfirm,
}: BanUserModalProps) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createBanUserSchema(t), [t]);

  const form = useForm<BanUserFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    try {
      await onConfirm(values.reason);
      onClose();
    } catch (error) {
      const mapped = applyServerValidationErrors(error, form.setError);
      if (!mapped) {
        form.setError("root", {
          type: "server",
          message: getUserFriendlyErrorMessage(error, lang),
        });
      }
    }
  });

  const rootError = form.formState.errors.root?.message;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ban-modal-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle
              id="ban-modal-title"
              className="flex items-center gap-2 text-destructive"
            >
              <ShieldAlert className="size-5" />
              <span>{t("adminUsers.banTitle")}</span>
            </CardTitle>
            <CardDescription>
              {user.fullName} ({user.email}) — {t("adminUsers.banDesc")}
            </CardDescription>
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
          <CardContent className="space-y-4">
            {rootError ? (
              <Alert variant="destructive">
                <AlertDescription>{rootError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="ban-reason">{t("adminUsers.banReasonLabel")}</Label>
              <textarea
                id="ban-reason"
                className={TEXTAREA_CLASSES}
                placeholder={t("adminUsers.banReasonPlaceholder")}
                aria-invalid={!!form.formState.errors.reason}
                {...form.register("reason")}
              />
              {form.formState.errors.reason ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.reason.message}
                </p>
              ) : null}
            </div>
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
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {isPending ? t("adminUsers.saving") : t("adminUsers.banConfirm")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

interface UnbanUserModalProps {
  user: AdminUser;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (note?: string) => Promise<void>;
}

export function UnbanUserModal({
  user,
  isPending,
  onClose,
  onConfirm,
}: UnbanUserModalProps) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createUnbanUserSchema(t), [t]);

  const form = useForm<UnbanUserFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { note: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    try {
      await onConfirm(values.note?.trim() || undefined);
      onClose();
    } catch (error) {
      const mapped = applyServerValidationErrors(error, form.setError);
      if (!mapped) {
        form.setError("root", {
          type: "server",
          message: getUserFriendlyErrorMessage(error, lang),
        });
      }
    }
  });

  const rootError = form.formState.errors.root?.message;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unban-modal-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle
              id="unban-modal-title"
              className="flex items-center gap-2"
            >
              <ShieldCheck className="size-5 text-primary" />
              <span>{t("adminUsers.unbanTitle")}</span>
            </CardTitle>
            <CardDescription>
              {user.fullName} ({user.email}) — {t("adminUsers.unbanDesc")}
            </CardDescription>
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
          <CardContent className="space-y-4">
            {rootError ? (
              <Alert variant="destructive">
                <AlertDescription>{rootError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="unban-note">
                {t("adminUsers.unbanNoteLabel")}
              </Label>
              <textarea
                id="unban-note"
                className={TEXTAREA_CLASSES}
                placeholder={t("adminUsers.unbanNotePlaceholder")}
                aria-invalid={!!form.formState.errors.note}
                {...form.register("note")}
              />
              {form.formState.errors.note ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.note.message}
                </p>
              ) : null}
            </div>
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
              {isPending ? t("adminUsers.saving") : t("adminUsers.unbanConfirm")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

interface UpdateRoleModalProps {
  user: AdminUser;
  targetRole: "Admin" | "User";
  isPending: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => Promise<void>;
}

export function UpdateRoleModal({
  user,
  targetRole,
  isPending,
  onClose,
  onConfirm,
}: UpdateRoleModalProps) {
  const { lang, t } = useI18n();
  const schema = useMemo(() => createUpdateRoleSchema(t), [t]);
  const isPromote = targetRole === "Admin";

  const form = useForm<UpdateRoleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    try {
      await onConfirm(values.reason?.trim() || undefined);
      onClose();
    } catch (error) {
      const mapped = applyServerValidationErrors(error, form.setError);
      if (!mapped) {
        form.setError("root", {
          type: "server",
          message: getUserFriendlyErrorMessage(error, lang),
        });
      }
    }
  });

  const rootError = form.formState.errors.root?.message;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-modal-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle id="role-modal-title" className="flex items-center gap-2">
              <UserCog className="size-5 text-primary" />
              <span>
                {isPromote
                  ? t("adminUsers.roleTitlePromote")
                  : t("adminUsers.roleTitleDemote")}
              </span>
            </CardTitle>
            <CardDescription>
              {user.fullName} ({user.email}) —{" "}
              {isPromote
                ? t("adminUsers.roleDescPromote")
                : t("adminUsers.roleDescDemote")}
            </CardDescription>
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
          <CardContent className="space-y-4">
            {rootError ? (
              <Alert variant="destructive">
                <AlertDescription>{rootError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="role-reason">
                {t("adminUsers.roleReasonLabel")}
              </Label>
              <textarea
                id="role-reason"
                className={TEXTAREA_CLASSES}
                placeholder={t("adminUsers.roleReasonPlaceholder")}
                aria-invalid={!!form.formState.errors.reason}
                {...form.register("reason")}
              />
              {form.formState.errors.reason ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.reason.message}
                </p>
              ) : null}
            </div>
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
            <Button
              type="submit"
              variant={isPromote ? "default" : "destructive"}
              disabled={isPending}
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {isPending ? t("adminUsers.saving") : t("adminUsers.roleConfirm")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
