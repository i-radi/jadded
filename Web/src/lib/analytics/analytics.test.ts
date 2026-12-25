import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("@/config/env", () => ({ env }));

import {
  ATTRIBUTION_TTL_MS,
  captureAttribution,
  getAttribution,
} from "@/lib/analytics/attribution";
import { browser } from "@/lib/analytics/browser";
import {
  CONSENT_STORAGE_KEY,
  CONSENT_TTL_MS,
  readConsent,
  resetConsentState,
  saveConsent,
} from "@/lib/analytics/consent";
import { withdrawTools } from "@/lib/analytics/tools";
import { resetTrackingState, track } from "@/lib/analytics/track";

const IDS = {
  NEXT_PUBLIC_DEMO_MODE: false,
  NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-TEST",
  NEXT_PUBLIC_META_PIXEL_ID: "123",
  NEXT_PUBLIC_CLARITY_PROJECT_ID: "clar",
};

const scripts = () =>
  [...document.querySelectorAll("script[data-analytics]")].map(
    (script) => (script as HTMLScriptElement).src
  );
const gaEvents = () =>
  (window.dataLayer ?? [])
    .map((entry) => Array.from(entry as ArrayLike<unknown>))
    .filter((entry) => entry[0] === "event");
const pixelEvents = () =>
  (window.fbq?.queue ?? []).filter(
    (entry) => (entry as unknown[])[0] === "track"
  );
const visit = (path: string) => window.history.replaceState(null, "", path);
const pageView = () =>
  track({ name: "page_view", path: window.location.pathname });

beforeEach(() => {
  Object.assign(env, IDS);
  visit("/");
});

afterEach(() => {
  resetTrackingState();
  resetConsentState();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("consent gating", () => {
  it("loads nothing before a choice or after declining", () => {
    pageView();
    saveConsent("denied");
    track({ name: "contact", listingId: "a", channel: "phone" });
    expect(scripts()).toEqual([]);
    expect(window.gtag).toBeUndefined();
    expect(window.fbq).toBeUndefined();
    expect(window.clarity).toBeUndefined();
  });

  it("loads the three tools once accepted, with consent mode defaults first", () => {
    saveConsent("granted");
    pageView();
    pageView();
    expect(scripts()).toEqual([
      "https://www.googletagmanager.com/gtag/js?id=G-TEST",
      "https://connect.facebook.net/en_US/fbevents.js",
      "https://www.clarity.ms/tag/clar",
    ]);
    const first = Array.from(window.dataLayer![0] as ArrayLike<unknown>);
    expect(first.slice(0, 2)).toEqual(["consent", "default"]);
    expect(first[2]).toMatchObject({ analytics_storage: "denied" });
    expect(gaEvents()).toHaveLength(1);
    expect(pixelEvents()).toEqual([["track", "PageView"]]);
  });

  it.each(["/admin", "/admin/users", "/account"])("loads nothing on %s", (path) => {
    saveConsent("granted");
    visit(path);
    pageView();
    expect(scripts()).toEqual([]);
  });

  it("loads only the tools that have an ID, and none in demo mode", () => {
    saveConsent("granted");
    env.NEXT_PUBLIC_DEMO_MODE = true;
    pageView();
    expect(scripts()).toEqual([]);

    env.NEXT_PUBLIC_DEMO_MODE = false;
    env.NEXT_PUBLIC_GA_MEASUREMENT_ID = undefined;
    env.NEXT_PUBLIC_CLARITY_PROJECT_ID = undefined;
    pageView();
    expect(scripts()).toEqual(["https://connect.facebook.net/en_US/fbevents.js"]);
  });

  it("turns a client-side move into a private route into a full load", () => {
    saveConsent("granted");
    pageView();
    const load = vi.spyOn(browser, "load").mockImplementation(() => {});
    window.history.pushState(null, "", "/account");
    expect(load).toHaveBeenCalledWith(
      `${window.location.origin}/account`,
      false
    );
    expect(window.location.pathname).toBe("/");
  });

  it("keeps the e-mail out of the address bar", () => {
    saveConsent("granted");
    visit("/verify-email?email=a%40b.com&cooldown=60");
    pageView();
    expect(window.location.search).toBe("?cooldown=60");
    window.history.pushState(null, "", "/reset-password?email=a%40b.com");
    expect(window.location.search).toBe("");
  });

  it("clears cookies and reloads when consent is withdrawn", () => {
    saveConsent("granted");
    pageView();
    document.cookie = "_fbp=1; path=/";
    document.cookie = "keep=1; path=/";
    const reload = vi.spyOn(browser, "reload").mockImplementation(() => {});
    saveConsent("denied");
    withdrawTools();
    expect(reload).toHaveBeenCalled();
    expect(document.cookie).toBe("keep=1");
  });

  it("forgets the choice after 180 days", () => {
    saveConsent("denied");
    expect(readConsent()).toBe("denied");
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + CONSENT_TTL_MS + 1);
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).not.toBeNull();
    expect(readConsent()).toBeNull();
  });
});

describe("events fire once", () => {
  beforeEach(() => saveConsent("granted"));

  it("reports a contact once per listing per session", () => {
    track({ name: "contact", listingId: "a", channel: "phone", category: "c" });
    track({ name: "contact", listingId: "a", channel: "whatsapp" });
    track({ name: "contact", listingId: "b", channel: "whatsapp" });
    expect(gaEvents().map((entry) => entry[1])).toEqual(["contact", "contact"]);
    expect(pixelEvents()).toHaveLength(2);
  });

  it("reports a registration and a submission once, without the user id", () => {
    const registration = {
      name: "complete_registration",
      method: "email",
      userId: "u1",
    } as const;
    track(registration);
    track(registration);
    track({ name: "submit_listing", listingId: "a", category: "c" });
    track({ name: "submit_listing", listingId: "a", category: "c" });
    expect(gaEvents().map((entry) => entry.slice(1))).toEqual([
      ["sign_up", { method: "email" }],
      ["generate_lead", { listing_id: "a", category: "c" }],
    ]);
    expect(pixelEvents()).toEqual([
      ["track", "CompleteRegistration", { method: "email" }],
      ["track", "SubmitApplication", { content_ids: ["a"], content_category: "c" }],
    ]);
  });
});

describe("UTM capture", () => {
  it("stores the first campaign landing and never overwrites it", () => {
    vi.spyOn(document, "referrer", "get").mockReturnValue(
      "https://l.facebook.com/l.php?u=x"
    );
    visit("/listings/1?utm_source=%20fb%00%20&utm_medium=cpc&x=1");
    captureAttribution();
    visit("/?utm_source=google");
    captureAttribution();
    expect(getAttribution()).toEqual({
      utmSource: "fb",
      utmMedium: "cpc",
      referrerHost: "l.facebook.com",
      landingPath: "/listings/1",
    });
  });

  it("truncates long values and ignores visits without UTM", () => {
    visit("/?q=1");
    captureAttribution();
    expect(getAttribution()).toBeUndefined();
    visit(`/?utm_campaign=${"c".repeat(500)}`);
    captureAttribution();
    expect(getAttribution()?.utmCampaign).toHaveLength(200);
  });

  it("reads them from the sign-in redirect of a protected landing page", () => {
    visit(`/login?redirect=${encodeURIComponent("//evil.test/?utm_source=x")}`);
    captureAttribution();
    expect(getAttribution()).toBeUndefined();

    const target = "/sell?utm_source=fb&utm_campaign=launch";
    visit(`/login?redirect=${encodeURIComponent(target)}`);
    captureAttribution();
    expect(getAttribution()).toEqual({
      utmSource: "fb",
      utmCampaign: "launch",
      landingPath: "/sell",
    });
  });

  it("expires after 90 days", () => {
    visit("/?utm_source=fb");
    captureAttribution();
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + ATTRIBUTION_TTL_MS + 1);
    expect(getAttribution()).toBeUndefined();
  });
});
