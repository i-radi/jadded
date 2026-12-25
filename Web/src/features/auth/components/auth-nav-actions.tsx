"use client";

import Link from "next/link";
import {
  BadgeCheck,
  Crown,
  Heart,
  List,
  LogOut,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useCurrentUser, useLogout } from "@/features/auth/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";

export function AuthNavActions() {
  const { data: user, isLoading } = useCurrentUser();
  const logoutMutation = useLogout();
  const { t } = useI18n();
  const { paidPlansEnabled } = usePublicConfig();

  if (isLoading) {
    return (
      <div className="h-9 w-28 animate-pulse rounded-md bg-muted" aria-hidden />
    );
  }

  if (user) {
    const isAdmin =
      user.role === "Admin" ||
      (Array.isArray(user.roles) && user.roles.includes("Admin"));

    return (
      <div data-signed-in className="flex items-center gap-2">
        <Link
          href="/sell"
          className={buttonVariants({ size: "sm" })}
        >
          <Plus className="size-4" />
          <span>{t("nav.sell")}</span>
        </Link>
        <Link
          href="/my-listings"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
          aria-label={t("nav.myListings")}
        >
          <List className="size-4" />
          <span className="hidden 2xl:inline">{t("nav.myListings")}</span>
        </Link>
        <Link
          href="/favorites"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
          aria-label={t("nav.favorites")}
        >
          <Heart className="size-4" />
          <span className="hidden 2xl:inline">{t("nav.favorites")}</span>
        </Link>
        {paidPlansEnabled ? (
          <Link
            href="/subscription"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            aria-label={t("nav.mySubscription")}
          >
            <Crown className="size-4" />
            <span className="hidden 2xl:inline">{t("nav.mySubscription")}</span>
          </Link>
        ) : null}
        {isAdmin ? (
          <Link
            href="/admin"
            aria-label={t("nav.adminPortal")}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ShieldCheck className="size-4 text-primary" />
            <span className="hidden 2xl:inline">{t("nav.adminPortal")}</span>
          </Link>
        ) : null}
        <Link
          href="/account"
          className="hidden items-center gap-1.5 rounded-full bg-secondary py-1 ps-1 pe-3 text-xs font-medium text-secondary-foreground transition-colors hover:bg-secondary/80 sm:inline-flex max-2xl:pe-1"
        >
          <UserAvatar
            name={user.fullName}
            avatarUrl={user.avatarUrl}
            size="sm"
            className="bg-background"
          />
          <span data-clarity-mask="true" className="sr-only 2xl:not-sr-only">{user.fullName}</span>
          {user.isVerifiedMerchant ? (
            <Badge variant="default" className="ms-1 hidden gap-1 px-1.5 py-0 text-[10px] xl:inline-flex">
              <BadgeCheck className="size-3" />
              {t("auth.verifiedMerchant")}
            </Badge>
          ) : null}
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => logoutMutation.mutate()}
          disabled={logoutMutation.isPending}
        >
          <LogOut className="size-4 rtl:rotate-180" />
          <span className="sr-only 2xl:not-sr-only">{t("nav.signOut")}</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        {t("nav.signIn")}
      </Link>
      <Link href="/register" className={buttonVariants({ size: "sm" })}>
        {t("nav.register")}
      </Link>
    </div>
  );
}
