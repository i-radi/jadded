import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn();
let pathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: (...args: unknown[]) => getMock(...args) },
  authHttpClient: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false, NEXT_PUBLIC_APP_ENV: "production" },
}));
vi.mock("@/features/geo", () => ({ GeoLocationSelector: () => null }));

import { MobileHeaderActions } from "@/app/[lang]/mobile-menu";
import { authKeys } from "@/features/auth/api/auth-api";
import { ar } from "@/lib/i18n";
import type { AuthUser } from "@/types/common";

const USER: AuthUser = {
  id: "u-1",
  fullName: "Ahmed Ali",
  email: "ahmed@example.com",
  roles: ["User"],
};

function setup(user: AuthUser | null, paidPlansEnabled = false) {
  getMock.mockResolvedValue({ paidPlansEnabled });
  const client = new QueryClient();
  client.setQueryData(authKeys.me(), user);
  const tree = () => (
    <QueryClientProvider client={client}>
      <MobileHeaderActions />
    </QueryClientProvider>
  );
  const view = render(tree());
  return { rerenderTree: () => view.rerender(tree()) };
}

const openButton = () => screen.getByRole("button", { name: ar["nav.openMenu"] });
function openMenu() {
  openButton().focus();
  fireEvent.click(openButton());
  return screen.getByRole("dialog", { name: ar["nav.menu"] });
}
const hrefs = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

describe("MobileHeaderActions", () => {
  beforeEach(() => {
    pathname = "/";
  });
  afterEach(() => {
    cleanup();
    getMock.mockReset();
  });

  it("offers sign in and register to guests, without account items", () => {
    setup(null);
    const dialog = openMenu();
    expect(hrefs(dialog)).toEqual(["/", "/sell", "/login", "/register"]);
    expect(within(dialog).queryByRole("button", { name: ar["nav.signOut"] })).toBeNull();
  });

  it("offers account items, admin and pricing when they apply", async () => {
    setup({ ...USER, roles: ["Admin"] }, true);
    const dialog = openMenu();
    await waitFor(() => expect(hrefs(dialog)).toContain("/pricing"));
    expect(hrefs(dialog)).toEqual([
      "/",
      "/sell",
      "/favorites",
      "/my-listings",
      "/account",
      "/subscription",
      "/pricing",
      "/admin",
    ]);
    expect(within(dialog).getByRole("button", { name: ar["nav.signOut"] })).toBeTruthy();
  });

  it("closes on Escape and gives focus back to the menu button", () => {
    setup(USER);
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(openButton());
  });

  it("keeps Tab focus inside the drawer", () => {
    setup(null);
    const dialog = openMenu();
    const close = within(dialog).getByRole("button", { name: ar["nav.closeMenu"] });
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    const last = document.activeElement as HTMLElement;
    expect(dialog.contains(last)).toBe(true);
    expect(last).not.toBe(close);
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(close);
  });

  it("closes when the route changes and stays closed on the way back", () => {
    const { rerenderTree } = setup(USER);
    openMenu();
    pathname = "/sell";
    rerenderTree();
    expect(screen.queryByRole("dialog")).toBeNull();
    pathname = "/";
    rerenderTree();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
