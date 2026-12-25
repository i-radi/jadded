"use client";

import { useEffect, useRef } from "react";
import { env } from "@/config/env";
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

/**
 * Google's own button; hands the fresh ID token to the caller. Renders nothing
 * without a client ID.
 */
export function GoogleIdentityButton({
  text,
  onCredential,
}: {
  text: "signin_with" | "signup_with" | "continue_with";
  onCredential: (idToken: string) => void;
}) {
  const clientId = env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { lang } = useI18n();
  const theme = useUiStore((s) => s.theme);
  const onCredentialRef = useRef(onCredential);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  });

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const renderGoogleButton = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      const container = containerRef.current;
      if (!gsi || !container) return;

      container.innerHTML = "";
      gsi.initialize({
        client_id: clientId,
        callback: (response) => {
          const idToken = response.credential?.trim();
          if (idToken) onCredentialRef.current(idToken);
        },
      });

      const containerWidth = container.offsetWidth;
      gsi.renderButton(container, {
        theme: theme === "dark" ? "filled_black" : "outline",
        size: "large",
        shape: "rectangular",
        text,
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
  }, [clientId, lang, text, theme]);

  if (!clientId) return null;

  return <div ref={containerRef} className="flex w-full justify-center" />;
}
