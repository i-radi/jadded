"use client";

import { useMemo } from "react";
import { createPortal } from "react-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BellRing, Compass, Loader2, MapPin, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { useI18n } from "@/hooks/use-i18n";
import { useJoinGeoWaitlist } from "@/features/geo/hooks/use-geo";
import {
  createWaitlistSchema,
  type WaitlistFormValues,
} from "@/features/geo/schemas/waitlist-schema";
import type { GeoDistrict, GeoGovernorate } from "@/features/geo/types";

interface ComingSoonWaitlistModalProps {
  governorate: GeoGovernorate;
  district?: GeoDistrict | null;
  onClose: () => void;
  onBrowseAlexandria: () => void;
}

export function ComingSoonWaitlistModal({
  governorate,
  district,
  onClose,
  onBrowseAlexandria,
}: ComingSoonWaitlistModalProps) {
  const { lang, t } = useI18n();
  const joinMutation = useJoinGeoWaitlist();
  const schema = useMemo(() => createWaitlistSchema(t), [t]);

  const form = useForm<WaitlistFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      phoneNumber: "",
      email: "",
    },
  });

  const areaName = useMemo(() => {
    const govName = lang === "ar" ? governorate.nameAr : governorate.nameEn;
    if (!district) return govName;
    const distName = lang === "ar" ? district.nameAr : district.nameEn;
    return `${govName} — ${distName}`;
  }, [district, governorate, lang]);

  const onSubmit = form.handleSubmit((values) => {
    form.clearErrors("root");
    joinMutation.mutate(
      {
        governorateId: governorate.id,
        districtId: district?.id ?? null,
        phoneNumber: values.phoneNumber?.trim() || null,
        email: values.email?.trim() || null,
      },
      {
        onSuccess: () => {
          onClose();
        },
        onError: (error) => {
          const mapped = applyServerValidationErrors(error, form.setError);
          if (!mapped) {
            form.setError("root", {
              type: "server",
              message: getUserFriendlyErrorMessage(error, lang),
            });
          }
        },
      }
    );
  });

  const rootError = form.formState.errors.root?.message;

  // Portalled: the blurred header would otherwise contain this fixed overlay.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="waitlist-modal-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1.5 text-start">
            <Badge variant="secondary" className="gap-1">
              <MapPin className="size-3" />
              <span>{t("geo.comingSoonBadge")}</span>
            </Badge>
            <CardTitle id="waitlist-modal-title" className="text-xl font-bold">
              {t("geo.waitlistTitle").replace("{area}", areaName)}
            </CardTitle>
            <CardDescription>{t("geo.waitlistSubtitle")}</CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("adminGeo.close")}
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
              <Label htmlFor="waitlist-phone">
                {t("geo.waitlistPhoneLabel")}
              </Label>
              <Input
                id="waitlist-phone"
                type="tel"
                autoComplete="tel"
                dir="ltr"
                placeholder={t("geo.waitlistPhonePlaceholder")}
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
              <Label htmlFor="waitlist-email">
                {t("geo.waitlistEmailLabel")}
              </Label>
              <Input
                id="waitlist-email"
                type="email"
                autoComplete="email"
                dir="ltr"
                placeholder={t("geo.waitlistEmailPlaceholder")}
                aria-invalid={!!form.formState.errors.email}
                {...form.register("email")}
              />
              {form.formState.errors.email ? (
                <p className="text-start text-xs text-destructive">
                  {form.formState.errors.email.message}
                </p>
              ) : null}
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-2.5">
            <Button
              type="submit"
              className="w-full"
              disabled={joinMutation.isPending}
            >
              {joinMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <BellRing className="size-4" />
              )}
              {joinMutation.isPending
                ? t("geo.waitlistSubmitting")
                : t("geo.waitlistSubmitBtn")}
            </Button>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={onBrowseAlexandria}
            >
              <Compass className="size-4" />
              {t("geo.browseAlexandriaBtn")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>,
    document.body
  );
}
