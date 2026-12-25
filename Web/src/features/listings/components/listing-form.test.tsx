import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/features/listings/hooks/use-listings", () => ({
  useSellerQuota: () => ({ data: undefined }),
  useListingCategories: () => ({
    data: [{ id: "c-1", nameEn: "Fans", nameAr: "مراوح", allowsVideo: true }],
  }),
  useListingActiveGeo: () => ({ data: [] }),
  useCreateListing: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/features/listings/components/photo-dropzone", () => ({
  PhotoDropzone: () => null,
}));
vi.mock("@/features/listings/components/video-field", () => ({
  VideoField: ({
    value,
    onChange,
  }: {
    value: string | null | undefined;
    onChange: (id: string) => void;
  }) => (
    <button type="button" onClick={() => onChange("v-1")}>
      video:{value ?? "none"}
    </button>
  ),
}));

import { ListingForm } from "@/features/listings/components/listing-form";
import type { ListingDetail } from "@/features/listings/types";
import { AppError } from "@/lib/errors/app-error";
import { ar } from "@/lib/i18n";

const listing = {
  id: "l-1",
  categoryId: "c-1",
  districtId: "d-1",
  title: "Desk fan",
  description: "Works well, two years old",
  priceEgp: 500,
  condition: "UsedGood",
  status: "Approved",
  photos: [1, 2, 3].map((n) => ({ storageKey: `k${n}`, url: `u${n}` })),
} as unknown as ListingDetail;

describe("ListingForm with a stale video", () => {
  it("forgets the upload so the next save does not fail again", async () => {
    const save = vi.fn().mockRejectedValueOnce(
      new AppError({
        message: "raw",
        code: "VALIDATION_ERROR",
        apiCode: "VIDEO_NOT_FOUND",
        status: 422,
      })
    );
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <ListingForm mode="edit" initialListing={listing} onSubmitEdit={save} />
      </QueryClientProvider>
    );
    const submit = () => fireEvent.submit(container.querySelector("form")!);

    fireEvent.click(screen.getByRole("button", { name: "video:none" }));
    submit();

    expect(
      await screen.findByText(ar["err.videoNotFound"])
    ).toBeInTheDocument();
    expect(save.mock.calls[0]?.[0].videoId).toBe("v-1");
    expect(
      screen.getByRole("button", { name: "video:none" })
    ).toBeInTheDocument();

    submit();
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1]?.[0]).not.toHaveProperty("videoId");
  });
});
