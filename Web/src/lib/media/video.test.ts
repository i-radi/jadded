import { describe, expect, it } from "vitest";
import { checkVideoFile } from "@/lib/media/video";

const limits = { maxSeconds: 30, maxMb: 1 };
const file = (name: string, type: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type });
const lasting = (seconds: number | null) => async () => seconds;

describe("checkVideoFile", () => {
  it("accepts MP4, MOV and WebM within the limits", async () => {
    for (const [name, type] of [
      ["a.mp4", "video/mp4"],
      ["a.mov", "video/quicktime"],
      ["a.webm", "video/webm"],
      ["a.MOV", ""],
    ] as const) {
      await expect(
        checkVideoFile(file(name, type), limits, lasting(30.4))
      ).resolves.toBeNull();
    }
  });

  it("rejects other types, big files and long videos", async () => {
    await expect(
      checkVideoFile(file("a.avi", "video/x-msvideo"), limits, lasting(5))
    ).resolves.toBe("type");
    await expect(
      checkVideoFile(
        file("a.mp4", "video/mp4", 1024 * 1024 + 1),
        limits,
        lasting(5)
      )
    ).resolves.toBe("size");
    await expect(
      checkVideoFile(file("a.mp4", "video/mp4"), limits, lasting(31))
    ).resolves.toBe("duration");
  });

  it("leaves an unreadable duration to the server", async () => {
    await expect(
      checkVideoFile(file("a.mov", "video/quicktime"), limits, lasting(null))
    ).resolves.toBeNull();
  });
});
