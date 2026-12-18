"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { env } from "@/config/env";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useGoogleLogin } from "@/features/auth/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { useUiStore } from "@/stores/ui-store";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsId {
  initialize: (options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: "popup" | "redirect";
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      width?: number;
      locale?: string;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GIS_SCRIPT_ID = "google-identity-services-script";
const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";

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
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const googleLoginMutation = useGoogleLogin(redirectTo);
  const { lang, t } = useI18n();
  const theme = useUiStore((s) => s.theme);

  const mutateRef = useRef(googleLoginMutation.mutate);
  const onErrorRef = useRef(onError);
  const langRef = useRef(lang);

  useEffect(() => {
    mutateRef.current = googleLoginMutation.mutate;
    onErrorRef.current = onError;
    langRef.current = lang;
  });

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const renderGoogleButton = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      const container = buttonContainerRef.current;
      if (!gsi || !container) return;

      container.innerHTML = "";
      gsi.initialize({
        client_id: clientId,
        callback: (response) => {
          const idToken = response.credential?.trim();
          if (!idToken) return;
          mutateRef.current(idToken, {
            onError: (error) => {
              const message = getUserFriendlyErrorMessage(error, langRef.current);
              if (onErrorRef.current) {
                onErrorRef.current(message);
              } else {
                toast.error(message);
              }
            },
          });
        },
      });

      const containerWidth = container.offsetWidth;
      gsi.renderButton(container, {
        theme: theme === "dark" ? "filled_black" : "outline",
        size: "large",
        shape: "rectangular",
        text: mode === "register" ? "signup_with" : "signin_with",
        locale: lang === "ar" ? "ar" : "en",
        width: containerWidth > 0 ? Math.min(containerWidth, 400) : 320,
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
      return () => {
        cancelled = true;
      };
    }

    let script = document.getElementById(
      GIS_SCRIPT_ID
    ) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = GIS_SCRIPT_ID;
      script.src = GIS_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener("load", renderGoogleButton);
    return () => {
      cancelled = true;
      script?.removeEventListener("load", renderGoogleButton);
    };
  }, [clientId, lang, mode, theme]);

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
        <div ref={buttonContainerRef} className="flex w-full justify-center" />
      </div>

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
