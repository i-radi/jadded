"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  useAcceptTerms,
  useCurrentUser,
  useLogout,
} from "@/features/auth/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";

/** The text must stay readable, and the account deletable, without accepting. */
const OPEN_PATHS = new Set([
  "/terms",
  "/privacy",
  "/safety",
  "/prohibited-items",
  "/contact",
  "/about",
  "/faq",
  "/delete-account",
]);

/**
 * Blocking dialog for a signed-in user whose accepted terms are out of date
 * (R55): accept, or log out.
 */
export function TermsGate() {
  const pathname = usePathname().replace(/^\/(ar|en)(?=\/|$)/, "") || "/";
  const { data: user } = useCurrentUser();
  const open = Boolean(user?.requiresTermsAcceptance) && !OPEN_PATHS.has(pathname);

  return open ? <TermsDialog /> : null;
}

function TermsDialog() {
  const { lang, t } = useI18n();
  const accept = useAcceptTerms();
  const logout = useLogout();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Keeps the keyboard inside: nothing behind the dialog may be used.
  const trapFocus = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || !panel.current) return;
    const items = panel.current.querySelectorAll<HTMLElement>(
      "a[href], button:not([disabled])"
    );
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel.current)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const busy = accept.isPending || logout.isPending;
  const link = "inline-flex min-h-11 min-w-11 items-center text-primary underline";

  return (
    <div className="fixed inset-0 z-60 flex items-end justify-center overflow-y-auto bg-background/90 p-4 backdrop-blur-xs sm:items-center">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="terms-gate-title"
        aria-describedby="terms-gate-body"
        tabIndex={-1}
        onKeyDown={trapFocus}
        className="max-h-full w-full max-w-md space-y-4 overflow-y-auto rounded-xl border border-border bg-card p-5 text-start text-card-foreground shadow-lg focus:outline-none"
      >
        <h2 id="terms-gate-title" className="text-lg font-semibold">
          {t("terms.gateTitle")}
        </h2>
        <p id="terms-gate-body" className="text-sm leading-7 text-muted-foreground">
          {t("terms.gateBody")}
        </p>
        <div className="flex flex-wrap gap-x-4 text-sm font-medium">
          <Link href="/terms" className={link}>
            {t("terms.noticeTerms")}
          </Link>
          <Link href="/privacy" className={link}>
            {t("terms.noticePrivacy")}
          </Link>
          <Link href="/delete-account" className={link}>
            {t("terms.gateDeleteLink")}
          </Link>
        </div>
        {accept.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {getUserFriendlyErrorMessage(accept.error, lang)}
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            className="min-h-11"
            disabled={busy}
            onClick={() => accept.mutate()}
          >
            {accept.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {accept.isPending ? t("terms.gateAccepting") : t("terms.gateAccept")}
          </Button>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={busy}
            onClick={() => logout.mutate()}
          >
            {t("terms.gateLogout")}
          </Button>
        </div>
      </div>
    </div>
  );
}
