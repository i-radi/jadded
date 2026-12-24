import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const getMock = vi.fn();
const postMock = vi.fn();
const deleteMock = vi.fn();
const redirectMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
    put: vi.fn(),
    delete: (...args: unknown[]) => deleteMock(...args),
  },
  authHttpClient: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("@/features/listings/hooks/use-discovery", async (original) => ({
  ...(await original<object>()),
  redirectToLogin: () => redirectMock(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { BlockedUsersCard } from "@/features/listings/components/blocked-users-card";
import { ListingDetailView } from "@/features/listings/components/listing-detail-view";
import { getContactRevealErrorMessage } from "@/features/listings/hooks/use-discovery";
import type { PublicListingDetail } from "@/features/listings/types";
import { AppError } from "@/lib/errors/app-error";
import { ar, createTranslator } from "@/lib/i18n";

const listing: PublicListingDetail = {
  id: "l-1",
  title: "ثلاجة",
  description: "وصف",
  priceEgp: 5000,
  isNegotiable: false,
  condition: "UsedGood",
  defectDescription: null,
  hasDelivery: false,
  isFeatured: false,
  attributesJson: "{}",
  categoryId: "c-1",
  categoryNameAr: "أجهزة",
  categoryNameEn: "Appliances",
  governorateId: "g-1",
  governorateNameAr: "القاهرة",
  governorateNameEn: "Cairo",
  districtId: "d-1",
  districtNameAr: "المعادي",
  districtNameEn: "Maadi",
  photos: [],
  seller: {
    id: "seller-1",
    displayName: "Ahmed",
    accountType: "Individual",
    showroomName: null,
    isVerifiedMerchant: false,
    memberSince: "2026-01-01T00:00:00Z",
  },
  viewCount: 1,
  isFavorite: false,
  isOwner: false,
  isSellerBlocked: false,
  createdAt: "2026-12-01T00:00:00Z",
  approvedAt: null,
};

function mount(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

const view = (initial: PublicListingDetail | undefined, signedIn = true) =>
  mount(
    <ListingDetailView
      listingId="l-1"
      initialListing={initial}
      isAuthenticated={signedIn}
    />
  );

const button = (name: string) => screen.queryByRole("button", { name });
const contact = () =>
  screen.queryByRole("group", { name: ar["listingDetail.contactBarLabel"] });

describe("blocking a seller", () => {
  let blocked = false;

  beforeEach(() => {
    blocked = false;
    vi.clearAllMocks();
    getMock.mockImplementation(async (path: string) => {
      if (path === "/listings/l-1") {
        return { ...listing, isSellerBlocked: blocked };
      }
      if (path === "/blocks") {
        return {
          items: blocked
            ? [
                {
                  userId: "seller-1",
                  displayName: "Ahmed",
                  avatarUrl: null,
                  blockedAt: "2026-12-20T00:00:00Z",
                },
              ]
            : [],
          page: 1,
          pageSize: 20,
          totalCount: blocked ? 1 : 0,
        };
      }
      return [];
    });
    postMock.mockImplementation(async () => {
      blocked = true;
    });
    deleteMock.mockImplementation(async () => {
      blocked = false;
    });
  });

  it("sends a guest to sign in", () => {
    view(listing, false);
    fireEvent.click(button(ar["blocks.blockBtn"])!);

    expect(redirectMock).toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("is not offered to the owner", () => {
    view({ ...listing, isOwner: true });
    expect(button(ar["blocks.blockBtn"])).not.toBeInTheDocument();
  });

  it("confirms, hides the contact actions, and can be undone", async () => {
    view(listing);
    expect(contact()).toBeInTheDocument();

    fireEvent.click(button(ar["blocks.blockBtn"])!);
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.click(
      screen
        .getByRole("alertdialog")
        .querySelector("button.bg-destructive") as HTMLElement
    );

    expect(await screen.findByText(ar["blocks.banner"])).toBeInTheDocument();
    expect(postMock).toHaveBeenCalledWith("/blocks", { userId: "seller-1" });
    expect(contact()).not.toBeInTheDocument();

    fireEvent.click(button(ar["blocks.unblockBtn"])!);
    await waitFor(() => expect(contact()).toBeInTheDocument());
    expect(deleteMock).toHaveBeenCalledWith("/blocks/seller-1");
  });

  it("offers reporting from the confirmation", () => {
    view(listing);
    fireEvent.click(button(ar["blocks.blockBtn"])!);
    fireEvent.click(button(ar["blocks.reportInstead"])!);

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      ar["listings.report.title"]
    );
  });

  it("fetches through the proxy when the server could not (needs-session)", async () => {
    blocked = true;
    view(undefined);

    expect(await screen.findByText(ar["blocks.banner"])).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledWith("/listings/l-1");
    expect(contact()).not.toBeInTheDocument();
  });

  it("lists blocked users on the account page and unblocks", async () => {
    blocked = true;
    mount(<BlockedUsersCard />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: `${ar["blocks.unblockBtn"]} Ahmed`,
      })
    );

    expect(await screen.findByText(ar["blocks.empty"])).toBeInTheDocument();
  });

  it("keeps USER_BLOCKED neutral", () => {
    const error = new AppError({
      message: "blocked",
      code: "FORBIDDEN",
      apiCode: "USER_BLOCKED",
      status: 403,
    });
    expect(getContactRevealErrorMessage(error, createTranslator("ar"), "ar")).toBe(
      ar["err.userBlocked"]
    );
  });
});
