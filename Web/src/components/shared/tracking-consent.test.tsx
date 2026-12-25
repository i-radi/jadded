import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("@/config/env", () => ({ env }));
let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

import { TrackingConsent } from "@/components/shared/tracking-consent";
import { openPrivacyChoices, readConsent } from "@/lib/analytics";
import { resetConsentState } from "@/lib/analytics/consent";
import { resetTrackingState } from "@/lib/analytics/track";
import { ar } from "@/lib/i18n";

const banner = () =>
  screen.queryByRole("region", { name: ar["consent.title"] });
const scripts = () => document.querySelectorAll("script[data-analytics]");

describe("consent banner", () => {
  afterEach(() => {
    cleanup();
    resetTrackingState();
    resetConsentState();
    window.localStorage.clear();
    pathname = "/";
    delete env.NEXT_PUBLIC_META_PIXEL_ID;
  });

  it("stays hidden when no tool is configured", () => {
    render(<TrackingConsent />);
    expect(banner()).toBeNull();
  });

  it("loads nothing until Accept, then remembers the choice", () => {
    env.NEXT_PUBLIC_META_PIXEL_ID = "1";
    render(<TrackingConsent />);
    expect(banner()).not.toBeNull();
    expect(scripts()).toHaveLength(0);
    fireEvent.click(screen.getByText(ar["consent.accept"]));
    expect(readConsent()).toBe("granted");
    expect(banner()).toBeNull();
    expect(scripts()).toHaveLength(1);
  });

  it("remembers Decline and reopens from the footer link", () => {
    env.NEXT_PUBLIC_META_PIXEL_ID = "1";
    render(<TrackingConsent />);
    fireEvent.click(screen.getByText(ar["consent.decline"]));
    expect(banner()).toBeNull();
    expect(readConsent()).toBe("denied");
    expect(scripts()).toHaveLength(0);
    cleanup();
    render(<TrackingConsent />);
    expect(banner()).toBeNull();
    openPrivacyChoices();
    cleanup();
    render(<TrackingConsent />);
    expect(banner()).not.toBeNull();
  });

  it("does not interrupt the admin area", () => {
    env.NEXT_PUBLIC_META_PIXEL_ID = "1";
    pathname = "/admin/users";
    render(<TrackingConsent />);
    expect(banner()).toBeNull();
  });
});
