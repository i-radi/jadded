/**
 * The only place that talks to Google, Meta and Microsoft. Nothing here runs
 * until `loadTools()` is called, which happens only after consent.
 */
import { browser } from "@/lib/analytics/browser";
import { getTrackingIds, isPrivatePath } from "@/lib/analytics/config";

type Fbq = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push?: unknown;
  loaded?: boolean;
  version?: string;
  disablePushState?: boolean;
};

type Clarity = {
  (...args: unknown[]): void;
  q?: unknown[];
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: Fbq;
    _fbq?: Fbq;
    clarity?: Clarity;
  }
}

/** Query parameters that must never reach a third party. */
const PERSONAL_PARAMS = ["email", "phone", "phoneNumber"];
const TRACKING_COOKIES = /^(_ga|_ga_.*|_gid|_gat.*|_gcl_.*|_fbp|_fbc|_clck|_clsk)$/;
const CONSENT_TYPES = [
  "ad_storage",
  "ad_user_data",
  "ad_personalization",
  "analytics_storage",
];

let loaded = false;
let removeRouteGuard: (() => void) | null = null;

export const toolsLoaded = () => loaded;

const consentState = (value: "granted" | "denied") =>
  Object.fromEntries(CONSENT_TYPES.map((type) => [type, value]));

function addScript(src: string) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  script.dataset.analytics = "true";
  document.head.appendChild(script);
}

function withoutPersonalParams(url: URL): string {
  PERSONAL_PARAMS.forEach((name) => url.searchParams.delete(name));
  return url.href;
}

/** Stops the loaded SDKs from reporting anything more in this document. */
function silence() {
  const { ga } = getTrackingIds();
  if (ga) (window as unknown as Record<string, unknown>)[`ga-disable-${ga}`] = true;
  window.clarity?.("stop");
}

/**
 * The SDKs watch the History API and record the screen, so once they are in the
 * page a client-side move to /admin or /account becomes a full document load,
 * which starts without them. Also keeps e-mail/phone out of the address bar.
 */
function installRouteGuard() {
  const history = window.history;
  const originals = {
    pushState: history.pushState,
    replaceState: history.replaceState,
  };

  (["pushState", "replaceState"] as const).forEach((method) => {
    history[method] = function (data, unused, url) {
      if (url === undefined || url === null) {
        originals[method].call(this, data, unused, url);
        return;
      }
      const next = new URL(String(url), window.location.href);
      if (next.origin === window.location.origin && isPrivatePath(next.pathname)) {
        silence();
        browser.load(next.href, method === "replaceState");
        return;
      }
      originals[method].call(this, data, unused, withoutPersonalParams(next));
    };
  });

  const onPopState = () => {
    if (!isPrivatePath(window.location.pathname)) return;
    silence();
    browser.reload();
  };
  window.addEventListener("popstate", onPopState);

  return () => {
    history.pushState = originals.pushState;
    history.replaceState = originals.replaceState;
    window.removeEventListener("popstate", onPopState);
  };
}

/* The three functions below are the vendors' official loader snippets. */

function loadGoogleAnalytics(id: string) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js only understands the `arguments` object, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
  window.gtag("consent", "default", consentState("denied"));
  window.gtag("consent", "update", consentState("granted"));
  window.gtag("js", new Date());
  // Page views are sent by us, so private routes can never be reported.
  window.gtag("config", id, { send_page_view: false });
  addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`);
}

function loadMetaPixel(id: string) {
  if (!window.fbq) {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    } as Fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq = window._fbq ?? fbq;
    addScript("https://connect.facebook.net/en_US/fbevents.js");
  }
  // No automatic history page views, and no scraping of button texts or forms.
  window.fbq.disablePushState = true;
  window.fbq("set", "autoConfig", false, id);
  window.fbq("init", id);
}

function loadClarity(id: string) {
  if (!window.clarity) {
    const clarity: Clarity = function () {
      // Clarity replays the `arguments` objects from this queue.
      // eslint-disable-next-line prefer-rest-params
      (clarity.q = clarity.q || []).push(arguments);
    };
    window.clarity = clarity;
    addScript(`https://www.clarity.ms/tag/${encodeURIComponent(id)}`);
  }
  window.clarity("consentv2", {
    ad_Storage: "granted",
    analytics_Storage: "granted",
  });
}

export function loadTools(): void {
  if (loaded || isPrivatePath(window.location.pathname)) return;
  const { ga, pixel, clarity } = getTrackingIds();
  if (!ga && !pixel && !clarity) return;
  loaded = true;

  const current = new URL(window.location.href);
  if (PERSONAL_PARAMS.some((name) => current.searchParams.has(name))) {
    window.history.replaceState(
      window.history.state,
      "",
      withoutPersonalParams(current)
    );
  }
  removeRouteGuard = installRouteGuard();

  if (ga) loadGoogleAnalytics(ga);
  if (pixel) loadMetaPixel(pixel);
  if (clarity) loadClarity(clarity);
}

/** Removes the first-party cookies the tools set on this site. */
export function removeTrackingCookies(): void {
  const labels = window.location.hostname.split(".");
  const domains = [""];
  for (let i = 0; i < labels.length - 1; i += 1) {
    domains.push(`; domain=.${labels.slice(i).join(".")}`);
  }
  for (const pair of document.cookie.split(";")) {
    const name = pair.split("=")[0]?.trim() ?? "";
    if (!TRACKING_COOKIES.test(name)) continue;
    for (const domain of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  }
}

/**
 * Consent withdrawn. Tells each loaded SDK, clears our cookies and reloads so
 * their scripts are gone. Data already sent, and cookies on the vendors' own
 * domains, cannot be removed from here.
 */
export function withdrawTools(): void {
  if (loaded) {
    window.gtag?.("consent", "update", consentState("denied"));
    window.fbq?.("consent", "revoke");
    window.clarity?.("consent", false);
    silence();
  }
  removeTrackingCookies();
  if (loaded) browser.reload();
}

export function resetToolsState(): void {
  removeRouteGuard?.();
  removeRouteGuard = null;
  loaded = false;
  delete window.dataLayer;
  delete window.gtag;
  delete window.fbq;
  delete window._fbq;
  delete window.clarity;
  document
    .querySelectorAll("script[data-analytics]")
    .forEach((script) => script.remove());
}
