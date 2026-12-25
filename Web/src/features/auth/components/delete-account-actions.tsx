"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { DeleteAccountCard } from "@/features/auth/components/delete-account-card";
import { useCurrentUser } from "@/features/auth/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";

/**
 * Signed in: delete here (the terms gate stays off this page, so a visitor who
 * declines new terms can still leave). Otherwise a link to sign in.
 */
export function DeleteAccountActions() {
  const { t } = useI18n();
  const { data: user } = useCurrentUser();

  if (user) {
    return (
      <DeleteAccountCard
        email={user.email}
        hasPassword={user.hasPassword !== false}
        linkedProviders={user.linkedProviders}
      />
    );
  }

  return (
    <Link
      href="/login?redirect=/delete-account"
      className={buttonVariants({
        className: "h-auto min-h-11 whitespace-normal text-center",
      })}
    >
      {t("legal.signInToDelete")}
    </Link>
  );
}
