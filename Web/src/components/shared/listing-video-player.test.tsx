import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getListingVideo = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/listing-video", () => ({ getListingVideo }));
vi.mock("@/hooks/use-i18n", () => ({
  useI18n: () => ({ lang: "en", t: (key: string) => key }),
}));

import { ListingVideoPlayer } from "@/components/shared/listing-video-player";

describe("ListingVideoPlayer", () => {
  beforeEach(() => {
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    getListingVideo
      .mockReset()
      .mockResolvedValueOnce({ url: "https://r2.example/one" })
      .mockResolvedValue({ url: "https://r2.example/two" });
  });
  afterEach(cleanup);

  it("loads only on tap, muted, and asks again once when the URL fails", async () => {
    const { container } = render(
      <ListingVideoPlayer listingId="l1" title="Fridge" />
    );
    expect(container.querySelector("video")).toBeNull();
    expect(getListingVideo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "video.play" }));
    await waitFor(() =>
      expect(container.querySelector("video")?.getAttribute("src")).toBe(
        "https://r2.example/one"
      )
    );
    const video = container.querySelector("video")!;
    expect(video.muted).toBe(true);
    expect(video.autoplay).toBe(false);
    expect(video.getAttribute("preload")).toBe("none");

    fireEvent.error(video);
    await waitFor(() =>
      expect(container.querySelector("video")?.getAttribute("src")).toBe(
        "https://r2.example/two"
      )
    );
    fireEvent.error(container.querySelector("video")!);
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "video.playError"
    );
    expect(getListingVideo).toHaveBeenCalledTimes(2);
  });
});
