"use client";

import Link from "next/link";
import { BadgeCheck, LogOut, ShieldCheck, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useCurrentUser, useLogout } from "@/features/auth/hooks/use-auth";

export function AuthNavActions() {
  const { data: user, isLoading } = useCurrentUser();
  const logoutMutation = useLogout();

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
      <div className="flex items-center gap-2">
        {isAdmin ? (
          <Link
            href="/admin"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ShieldCheck className="size-4 text-primary" />
            <span>لوحة الإدارة</span>
          </Link>
        ) : null}
        <Link
          href="/account"
          className="hidden items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground transition-colors hover:bg-secondary/80 sm:inline-flex"
        >
          <User className="size-3.5" />
          <span>{user.fullName}</span>
          {user.isVerifiedMerchant ? (
            <Badge variant="default" className="ms-1 gap-1 px-1.5 py-0 text-[10px]">
              <BadgeCheck className="size-3" />
              تاجر موثّق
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
          <span>Sign out</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        Sign in
      </Link>
      <Link href="/register" className={buttonVariants({ size: "sm" })}>
        Register
      </Link>
    </div>
  );
}
