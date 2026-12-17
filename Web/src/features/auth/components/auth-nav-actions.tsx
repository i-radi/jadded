"use client";

import Link from "next/link";
import { LogOut, User } from "lucide-react";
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
    return (
      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground sm:inline-flex">
          <User className="size-3.5" />
          {user.fullName}
        </span>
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
