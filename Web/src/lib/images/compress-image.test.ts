import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkImageInput,
  compressImage,
  encodeUnderLimit,
  fitWithin,
  ImageProcessingError,
  JPEG_QUALITIES,
  MAX_IMAGE_INPUT_BYTES,
  toImageErrorKey,
} from "@/lib/images/compress-image";

const blobOfSize = (size: number) => ({ size }) as Blob;

describe("image size maths", () => {
  it("fits the longest edge and never upscales", () => {
    expect(fitWithin({ width: 4000, height: 3000 }, 1600)).toEqual({
      width: 1600,
      height: 1200,
    });
    expect(fitWithin({ width: 3000, height: 4000 }, 1600)).toEqual({
      width: 1200,
      height: 1600,
    });
    expect(fitWithin({ width: 800, height: 600 }, 1600)).toEqual({
      width: 800,
      height: 600,
    });
    expect(fitWithin({ width: 10000, height: 1 }, 1600).height).toBe(1);
  });
});

describe("encodeUnderLimit", () => {
  it("steps quality down until the file fits", async () => {
    const encode = vi.fn(async (_size: unknown, quality: number) =>
      blobOfSize(quality > 0.65 ? 2_000_000 : 900_000)
    );
    const blob = await encodeUnderLimit({ width: 4000, height: 3000 }, encode);
    expect(blob.size).toBe(900_000);
    expect(encode.mock.calls.map((call) => call[1])).toEqual([0.85, 0.75, 0.65]);
    expect(encode.mock.calls[0]?.[0]).toEqual({ width: 1600, height: 1200 });
  });

  it("shrinks further when the lowest quality is still too big", async () => {
    const encode = vi.fn(async (size: { width: number }) =>
      blobOfSize(size.width >= 1600 ? 1_500_000 : 500_000)
    );
    await encodeUnderLimit({ width: 1600, height: 1600 }, encode);
    expect(encode).toHaveBeenCalledTimes(JPEG_QUALITIES.length + 1);
    expect(encode.mock.lastCall?.[0]).toEqual({ width: 1280, height: 1280 });
  });

  it("gives up when nothing fits", async () => {
    await expect(
      encodeUnderLimit({ width: 100, height: 100 }, async () =>
        blobOfSize(2_000_000)
      )
    ).rejects.toMatchObject({ code: "failed" });
  });
});

describe("image error mapping", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("classifies the input", () => {
    expect(checkImageInput({ type: "image/heic", size: 10 })).toBeNull();
    expect(checkImageInput({ type: "", size: 10 })).toBeNull();
    expect(checkImageInput({ type: "application/pdf", size: 10 })).toBe("notImage");
    expect(checkImageInput({ type: "image/png", size: 0 })).toBe("unreadable");
    expect(
      checkImageInput({ type: "image/png", size: MAX_IMAGE_INPUT_BYTES })
    ).toBeNull();
    expect(
      checkImageInput({ type: "image/png", size: MAX_IMAGE_INPUT_BYTES + 1 })
    ).toBe("tooLarge");
  });

  it("maps errors to translation keys", () => {
    expect(toImageErrorKey(new ImageProcessingError("unreadable"))).toBe(
      "err.imageUnreadable"
    );
    expect(toImageErrorKey(new ImageProcessingError("tooLarge"))).toBe(
      "err.imageTooLarge"
    );
    expect(toImageErrorKey(new Error("boom"))).toBe("err.imageFailed");
  });

  it("reports a file the browser cannot decode as unreadable", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("no")));
    vi.stubGlobal(
      "Image",
      class {
        onerror: (() => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() => this.onerror?.());
        }
      }
    );
    vi.stubGlobal("URL", {
      createObjectURL: () => "blob:x",
      revokeObjectURL: vi.fn(),
    });
    await expect(
      compressImage(new File(["x"], "a.heic", { type: "image/heic" }))
    ).rejects.toMatchObject({ code: "unreadable" });
  });
});
