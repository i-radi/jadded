import { isPrivatePath, isTrackingConfigured } from "@/lib/analytics/config";
import { readConsent } from "@/lib/analytics/consent";
import { loadTools, resetToolsState } from "@/lib/analytics/tools";

/** Listing id and category only: never an e-mail, phone number or name. */
export type AnalyticsEvent =
  | { name: "page_view"; path: string }
  | {
      name: "complete_registration";
      method: "email" | "google";
      /** Only used to fire once; never sent. */
      userId?: string;
    }
  | { name: "submit_listing"; listingId: string; category?: string }
  | {
      name: "contact";
      listingId: string;
      channel: "phone" | "whatsapp";
      category?: string;
    };

let lastPagePath: string | null = null;
const firedInMemory = new Set<string>();

/** True the first time a key is seen in this browser session. */
function claimOnce(key: string): boolean {
  const storageKey = `jadded_tracked:${key}`;
  if (firedInMemory.has(storageKey)) return false;
  firedInMemory.add(storageKey);
  try {
    if (window.sessionStorage.getItem(storageKey)) return false;
    window.sessionStorage.setItem(storageKey, "1");
  } catch {
    // Blocked storage: the in-memory set still covers this page.
  }
  return true;
}

function send(event: AnalyticsEvent) {
  switch (event.name) {
    case "page_view":
      window.gtag?.("event", "page_view", {
        page_location: window.location.href,
        page_path: event.path,
        page_title: document.title,
      });
      window.fbq?.("track", "PageView");
      return;
    case "complete_registration":
      window.gtag?.("event", "sign_up", { method: event.method });
      window.fbq?.("track", "CompleteRegistration", { method: event.method });
      return;
    case "submit_listing":
      window.gtag?.("event", "generate_lead", {
        listing_id: event.listingId,
        category: event.category,
      });
      window.fbq?.("track", "SubmitApplication", {
        content_ids: [event.listingId],
        content_category: event.category,
      });
      return;
    case "contact":
      window.gtag?.("event", "contact", {
        listing_id: event.listingId,
        channel: event.channel,
        category: event.category,
      });
      window.fbq?.("track", "Contact", {
        content_ids: [event.listingId],
        content_category: event.category,
        channel: event.channel,
      });
  }
}

/**
 * The single entry point for tracking. Does nothing without IDs, without
 * consent, in demo mode or on private routes, and never throws into a feature.
 */
export function track(event: AnalyticsEvent): void {
  try {
    if (
      !isTrackingConfigured() ||
      readConsent() !== "granted" ||
      isPrivatePath(window.location.pathname)
    ) {
      return;
    }
    loadTools();

    if (event.name === "page_view") {
      if (event.path === lastPagePath) return;
      lastPagePath = event.path;
    } else if (event.name === "complete_registration") {
      if (!claimOnce(`registration:${event.userId ?? ""}`)) return;
    } else if (!claimOnce(`${event.name}:${event.listingId}`)) {
      return;
    }
    send(event);
  } catch {
    // Tracking must never break the action it measures.
  }
}

export function resetTrackingState(): void {
  lastPagePath = null;
  firedInMemory.clear();
  resetToolsState();
}
