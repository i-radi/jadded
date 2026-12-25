"use client";

import { toast } from "sonner";
import { env } from "@/config/env";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { GoogleIdentityButton } from "@/features/auth/components/google-identity-button";
import { TermsNotice } from "@/features/auth/components/terms-notice";
import { useGoogleLogin } from "@/features/auth/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";

interface GoogleSignInButtonProps {
  mode?: "login" | "register";
  redirectTo?: string;
  showDivider?: boolean;
  onError?: (message: string) => void;
}

export function GoogleSignInButton({
  mode = "login",
  redirectTo = "/",
  showDivider = true,
  onError,
}: GoogleSignInButtonProps) {
  const clientId = env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const googleLoginMutation = useGoogleLogin(redirectTo);
  const { lang, t } = useI18n();

  const signIn = (idToken: string) => {
    googleLoginMutation.mutate(idToken, {
      onError: (error) => {
        const message = getUserFriendlyErrorMessage(error, lang);
        if (onError) {
          onError(message);
        } else {
          toast.error(message);
        }
      },
    });
  };

  if (!clientId) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div
        className={`flex min-h-10 w-full items-center justify-center ${
          googleLoginMutation.isPending ? "pointer-events-none opacity-60" : ""
        }`}
      >
        <GoogleIdentityButton
          text={mode === "register" ? "signup_with" : "signin_with"}
          onCredential={signIn}
        />
      </div>

      {/* The register form shows the notice itself, under its button. */}
      {mode === "login" ? <TermsNotice /> : null}

      {showDivider ? (
        <div className="relative flex items-center py-1">
          <div className="w-full border-t border-border" />
          <span className="shrink-0 bg-card px-3 text-xs uppercase text-muted-foreground">
            {t("auth.orDivider")}
          </span>
          <div className="w-full border-t border-border" />
        </div>
      ) : null}
    </div>
  );
}
