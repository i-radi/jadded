import { describe, expect, it } from "vitest";
import { resolveVideoForm } from "@/features/listings/utils/video-form";

const fridge = { id: "fridge", allowsVideo: true };
const sofa = { id: "sofa", allowsVideo: false };
const create = {
  mode: "create" as const,
  hasSavedVideo: false,
  category: fridge,
};
const edit = {
  mode: "edit" as const,
  hasSavedVideo: true,
  category: fridge,
  savedCategoryId: "fridge",
};

describe("resolveVideoForm", () => {
  it("omits videoId unless there is something to say", () => {
    expect(resolveVideoForm({ ...create, videoId: undefined }).payload).toEqual(
      {}
    );
    expect(resolveVideoForm({ ...create, videoId: null }).payload).toEqual({});
    expect(resolveVideoForm({ ...create, videoId: "v1" }).payload).toEqual({
      videoId: "v1",
    });
    expect(resolveVideoForm({ ...edit, videoId: undefined }).payload).toEqual(
      {}
    );
    expect(resolveVideoForm({ ...edit, videoId: null }).payload).toEqual({
      videoId: null,
    });
    expect(resolveVideoForm({ ...edit, videoId: "v2" }).payload).toEqual({
      videoId: "v2",
    });
  });

  it("drops the video, with a notice, for a category without video", () => {
    const moved = resolveVideoForm({
      ...create,
      category: sofa,
      videoId: "v1",
    });
    expect(moved).toMatchObject({ clears: true, visible: false, payload: {} });
    expect(
      resolveVideoForm({ ...edit, category: sofa, videoId: undefined })
    ).toMatchObject({ clears: true, payload: { videoId: null } });
  });

  it("keeps a saved video when its own category was switched off", () => {
    const state = resolveVideoForm({
      ...edit,
      category: { id: "fridge", allowsVideo: false },
      videoId: undefined,
    });
    expect(state).toEqual({
      canUpload: false,
      visible: true,
      clears: false,
      payload: {},
    });
  });
});
