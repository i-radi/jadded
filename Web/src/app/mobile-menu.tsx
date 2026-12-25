"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Crown,
  Heart,
  LayoutGrid,
  List,
  LogIn,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Tags,
  User,
  UserPlus,
} from "lucide-react";
import { DirectionToggle } from "@/components/shared/direction-toggle";
import { EnvironmentBadge } from "@/components/shared/environment-badge";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useCurrentUser, useLogout } from "@/features/auth";
import { GeoLocationSelector } from "@/features/geo";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";
import { cn } from "@/lib/utils/cn";

const rowClasses = cn(
  buttonVariants({ variant: "ghost" }),
  "w-full justify-start gap-3"
);

/** Header controls below `lg`: the sell button plus the navigation drawer. */
export function MobileHeaderActions() {
  const { t } = useI18n();
  const pathname = usePathname();
  const { data: user, isLoading } = useCurrentUser();
  const logoutMutation = useLogout();
  const { paidPlansEnabled } = usePublicConfig();
  // The menu belongs to the page it was opened on, so navigating closes it.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  if (openedOn !== null && openedOn !== pathname) setOpenedOn(null);
  const open = openedOn !== null && openedOn === pathname;
  const close = () => setOpenedOn(null);

  // Rotating or resizing to the desktop layout must not leave a modal behind.
  useEffect(() => {
    const desktop = window.matchMedia?.("(min-width: 64rem)");
    if (!desktop) return;
    const handleChange = () => {
      if (desktop.matches) setOpenedOn(null);
    };
    desktop.addEventListener("change", handleChange);
    return () => desktop.removeEventListener("change", handleChange);
  }, []);

  const isAdmin =
    user?.role === "Admin" ||
    (Array.isArray(user?.roles) && user.roles.includes("Admin"));

  const item = (href: string, icon: ReactNode, label: string) => (
    <li>
      <Link href={href} className={rowClasses} onClick={close}>
        {icon}
        <span className="truncate">{label}</span>
      </Link>
    </li>
  );

  return (
    <div className="flex shrink-0 items-center gap-2 lg:hidden">
      <Link href="/sell" className={buttonVariants({ size: "sm" })}>
        <Plus className="size-4" aria-hidden="true" />
        <span>{t("nav.sell")}</span>
      </Link>
      <Button
        variant="outline"
        size="icon"
        onClick={() => setOpenedOn(pathname)}
        aria-label={t("nav.openMenu")}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Menu className="size-5" aria-hidden="true" />
      </Button>

      <Sheet
        open={open}
        onClose={close}
        title={t("nav.menu")}
        closeLabel={t("nav.closeMenu")}
      >
        {user ? (
          <div className="flex items-center gap-2 pb-3">
            <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="md" />
            <span
              data-clarity-mask="true"
              className="min-w-0 truncate text-sm font-semibold"
            >
              {user.fullName}
            </span>
          </div>
        ) : null}

        <nav aria-label={t("nav.menu")}>
          <ul className="space-y-1">
            {item("/", <LayoutGrid className="size-4" aria-hidden="true" />, t("nav.browse"))}
            {item("/sell", <Plus className="size-4" aria-hidden="true" />, t("nav.sell"))}
            {user ? (
              <>
                {item("/favorites", <Heart className="size-4" aria-hidden="true" />, t("nav.favorites"))}
                {item("/my-listings", <List className="size-4" aria-hidden="true" />, t("nav.myListings"))}
                {item("/account", <User className="size-4" aria-hidden="true" />, t("nav.account"))}
                {paidPlansEnabled
                  ? item("/subscription", <Crown className="size-4" aria-hidden="true" />, t("nav.mySubscription"))
                  : null}
              </>
            ) : null}
            {paidPlansEnabled
              ? item("/pricing", <Tags className="size-4" aria-hidden="true" />, t("nav.pricing"))
              : null}
            {isAdmin
              ? item("/admin", <ShieldCheck className="size-4 text-primary" aria-hidden="true" />, t("nav.adminPortal"))
              : null}
            {!user && !isLoading ? (
              <>
                {item("/login", <LogIn className="size-4 rtl:rotate-180" aria-hidden="true" />, t("nav.signIn"))}
                {item("/register", <UserPlus className="size-4" aria-hidden="true" />, t("nav.register"))}
              </>
            ) : null}
          </ul>
        </nav>

        <div className="mt-3 space-y-3 border-t border-border pt-3">
          <GeoLocationSelector inline />
          <div className="flex flex-wrap items-center gap-2">
            <DirectionToggle />
            <ThemeToggle />
            <EnvironmentBadge />
          </div>
          {user ? (
            <Button
              variant="ghost"
              className="w-full justify-start gap-3"
              disabled={logoutMutation.isPending}
              onClick={() => {
                close();
                logoutMutation.mutate();
              }}
            >
              <LogOut className="size-4 rtl:rotate-180" aria-hidden="true" />
              {t("nav.signOut")}
            </Button>
          ) : null}
        </div>
      </Sheet>
    </div>
  );
}
