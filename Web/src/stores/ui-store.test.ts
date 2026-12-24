import { describe, expect, it } from "vitest";
import { useUiStore } from "@/stores/ui-store";

describe("ui store language choice", () => {
  it.each([
    ["ltr", true],
    ["rtl", false],
  ])("migrates a stored %s without the flag to chosen=%s", async (dir, chosen) => {
    localStorage.setItem(
      "jadded-ui-preferences",
      JSON.stringify({ state: { dir, theme: "light" }, version: 0 })
    );

    await useUiStore.persist.rehydrate();

    expect(useUiStore.getState()).toMatchObject({ dir, languageChosen: chosen });
  });
});
