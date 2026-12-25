import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pageActions, readLangCookie } from "@/lib/i18n/lang";
import { useUiStore } from "@/stores/ui-store";

const reload = vi.spyOn(pageActions, "reload").mockImplementation(() => {});

async function rehydrate(state: object, version: number) {
  localStorage.setItem(
    "jadded-ui-preferences",
    JSON.stringify({ state, version })
  );
  await useUiStore.persist.rehydrate();
}

const clearCookie = () => {
  document.cookie = "jadded_lang=; Path=/; Max-Age=0";
};

describe("ui store language migration", () => {
  beforeEach(() => reload.mockClear());
  afterEach(clearCookie);

  it.each([
    ["version 0 ltr", { dir: "ltr" }, 0],
    ["version 1 chosen ltr", { dir: "ltr", languageChosen: true }, 1],
  ])("moves %s to the cookie and reloads once", async (_n, state, version) => {
    await rehydrate({ theme: "light", ...state }, version);

    expect(readLangCookie()).toBe("en");
    expect(useUiStore.getState().languageChosen).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    await useUiStore.persist.rehydrate();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["version 0 rtl", { dir: "rtl" }, 0, false],
    ["an adopted ltr", { dir: "ltr", languageChosen: false }, 1, false],
    ["a chosen rtl", { dir: "rtl", languageChosen: true }, 1, true],
  ])("does not reload for %s", async (_n, state, version, chosen) => {
    await rehydrate({ theme: "dark", ...state }, version);

    expect(readLangCookie()).toBeNull();
    expect(reload).not.toHaveBeenCalled();
    expect(useUiStore.getState()).toMatchObject({
      languageChosen: chosen,
      theme: "dark",
    });
  });

  it("keeps a cookie that already exists", async () => {
    document.cookie = "jadded_lang=ar; Path=/";

    await rehydrate({ dir: "ltr", languageChosen: true, theme: "light" }, 1);

    expect(readLangCookie()).toBe("ar");
    expect(reload).not.toHaveBeenCalled();
  });
});
