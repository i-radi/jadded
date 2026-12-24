import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const postMock = vi.fn();
const redirectMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: vi.fn(), post: (...args: unknown[]) => postMock(...args) },
}));
vi.mock("@/config/env", () => ({ env: { NEXT_PUBLIC_DEMO_MODE: false } }));
vi.mock("@/features/listings/hooks/use-discovery", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/listings/hooks/use-discovery")>()),
  redirectToLogin: () => redirectMock(),
}));

import { ListingContactCard } from "@/features/listings/components/listing-contact-card";
import { ar } from "@/lib/i18n";

function renderCard(isAuthenticated: boolean) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ListingContactCard listingId="a" isAuthenticated={isAuthenticated} />
    </QueryClientProvider>
  );
  return screen.getByRole("group", { name: ar["listingDetail.contactBarLabel"] });
}

describe("sticky contact bar", () => {
  afterEach(() => {
    cleanup();
    postMock.mockReset();
    redirectMock.mockReset();
  });

  it("sends guests to sign in without calling the API", () => {
    const bar = renderCard(false);
    fireEvent.click(
      within(bar).getByRole("button", { name: ar["listingDetail.stickyCall"] })
    );
    expect(redirectMock).toHaveBeenCalledTimes(1);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("reveals once and shows the number in the bar and the card", async () => {
    postMock.mockResolvedValue({
      channel: "phone",
      phoneNumber: "+201001234567",
      whatsAppUrl: "https://wa.me/201001234567",
    });
    const bar = renderCard(true);
    fireEvent.click(
      within(bar).getByRole("button", { name: ar["listingDetail.stickyCall"] })
    );
    await waitFor(() =>
      expect(screen.getAllByRole("link", { name: "+201001234567" })).toHaveLength(2)
    );
    expect(postMock).toHaveBeenCalledTimes(1);
  });
});
