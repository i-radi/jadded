"use client";

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import {
  arePrivacyChoicesOpen,
  captureAttribution,
  isPrivatePath,
  isTrackingConfigured,
  readConsent,
  saveConsent,
  subscribeConsent,
  toolsLoaded,
  track,
  withdrawTools,
  type ConsentChoice,
} from "@/lib/analytics";

const HEIGHT_VARIABLE = "--bottom-banner-height";

/**
 * Consent banner plus the page-view reporter (STORY-053). Mounted once, in the
 * root providers.
 */
export function TrackingConsent() {
  const pathname = usePathname();
  const { t } = useI18n();
  const banner = useRef<HTMLDivElement | null>(null);
  // The server cannot know the choice, so it renders nothing.
  const consent = useSyncExternalStore(
    subscribeConsent,
    () => readConsent() ?? "none",
    () => "server"
  );
  const reopened = useSyncExternalStore(
    subscribeConsent,
    arePrivacyChoicesOpen,
    () => false
  );
  const visible =
    consent !== "server" &&
    isTrackingConfigured() &&
    (reopened || (consent === "none" && !isPrivatePath(pathname)));

  useEffect(() => {
    captureAttribution();
  }, []);

  useEffect(() => {
    if (consent === "granted") track({ name: "page_view", path: pathname });
    // Withdrawn in another tab.
    else if (consent !== "server" && toolsLoaded()) withdrawTools();
  }, [consent, pathname]);

  // Pinned bars (the listing contact bar) sit above the banner.
  useLayoutEffect(() => {
    const element = banner.current;
    if (!visible || !element) return;
    const root = document.documentElement;
    const publish = () =>
      root.style.setProperty(HEIGHT_VARIABLE, `${element.offsetHeight}px`);
    publish();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(publish);
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      root.style.removeProperty(HEIGHT_VARIABLE);
    };
  }, [visible]);

  if (!visible) return null;

  const choose = (choice: ConsentChoice) => {
    saveConsent(choice);
    if (choice === "denied") withdrawTools();
  };

  return (
    <div
      ref={banner}
      role="region"
      aria-label={t("consent.title")}
      className="fixed inset-x-0 bottom-0 z-45 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg"
    >
      <div className="container mx-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-start text-xs leading-6 text-muted-foreground">
          {t("consent.message")}{" "}
          <Link href="/privacy" className="font-medium text-primary underline">
            {t("consent.privacyLink")}
          </Link>
        </p>
        <div className="grid shrink-0 grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={() => choose("granted")}>
            {t("consent.accept")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => choose("denied")}>
            {t("consent.decline")}
          </Button>
        </div>
      </div>
    </div>
  );
}
