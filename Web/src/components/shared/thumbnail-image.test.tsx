import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThumbnailImage } from "@/components/shared/thumbnail-image";

describe("thumbnail image", () => {
  it("falls back to the full photo when there is no thumbnail", () => {
    render(<ThumbnailImage thumbnailSrc={null} src="/full.jpg" alt="a" />);
    expect(screen.getByAltText("a")).toHaveAttribute("src", "/full.jpg");
  });

  it("falls back to the full photo when the thumbnail fails", () => {
    render(<ThumbnailImage thumbnailSrc="/t.jpg" src="/full.jpg" alt="a" />);
    const image = screen.getByAltText("a");
    expect(image).toHaveAttribute("src", "/t.jpg");
    expect(image).toHaveAttribute("loading", "lazy");

    fireEvent.error(image);

    expect(image).toHaveAttribute("src", "/full.jpg");
  });
});
