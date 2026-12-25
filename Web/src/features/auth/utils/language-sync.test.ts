import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authApi, authKeys } from "@/features/auth/api/auth-api";
import { startLanguageSync } from "@/features/auth/utils/language-sync";
import { pageActions, readLangCookie } from "@/lib/i18n/lang";
import { useUiStore } from "@/stores/ui-store";
import type { AuthUser } from "@/types/common";

const env = vi.hoisted(() => ({ NEXT_PUBLIC_DEMO_MODE: false }));
vi.mock("@/config/env", () => ({ env }));

const user = (preferredLanguage: "ar" | "en"): AuthUser => ({
  id: "u-1",
  fullName: "Jadded Buyer",
  email: "buyer@jadded.eg",
  roles: ["User"],
  preferredLanguage,
});

/** Lets the queued save settle. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("startLanguageSync", () => {
  let queryClient: QueryClient;
  let stop: () => void;
  const update = vi.spyOn(authApi, "updateLanguage");
  const reload = vi.spyOn(pageActions, "reload").mockImplementation(() => {});
  const signIn = async (language: "ar" | "en") => {
    queryClient.setQueryData(authKeys.me(), user(language));
    await flush();
  };
  const choose = (language: "ar" | "en") => {
    document.cookie = `jadded_lang=${language}; Path=/`;
    useUiStore.getState().markLanguageChosen();
  };
  const toggle = async () => {
    choose(readLangCookie() === "en" ? "ar" : "en");
    await flush();
  };

  beforeEach(() => {
    env.NEXT_PUBLIC_DEMO_MODE = false;
    useUiStore.setState({ languageChosen: false });
    document.cookie = "jadded_lang=; Path=/; Max-Age=0";
    document.documentElement.lang = "ar";
    reload.mockClear();
    update.mockReset().mockResolvedValue(user("en"));
    queryClient = new QueryClient();
    stop = startLanguageSync(queryClient);
  });

  afterEach(() => {
    stop();
    queryClient.clear();
  });

  it("adopts the account language when the browser has no explicit choice", async () => {
    await signIn("en");

    expect(readLangCookie()).toBe("en");
    expect(useUiStore.getState().languageChosen).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });

  it("pushes an explicit choice that differs, once", async () => {
    choose("en");
    await signIn("ar");
    await signIn("ar"); // stale refetch

    expect(update.mock.calls).toEqual([["en"]]);
    expect(readLangCookie()).toBe("en");
  });

  it("makes no request when already in sync", async () => {
    choose("en");
    await signIn("en");

    expect(update).not.toHaveBeenCalled();
  });

  it("saves each language change while signed in", async () => {
    await signIn("ar");
    await toggle();
    await toggle();

    expect(update.mock.calls).toEqual([["en"], ["ar"]]);
  });

  it("stays silent on failure without retrying in a loop", async () => {
    update.mockRejectedValue(new Error("offline"));
    await signIn("ar");
    await toggle();
    await signIn("ar");

    expect(update).toHaveBeenCalledTimes(1);
    expect(readLangCookie()).toBe("en");
  });

  it("does nothing while signed out, and re-checks at the next sign-in", async () => {
    await toggle();
    expect(update).not.toHaveBeenCalled();

    update.mockRejectedValue(new Error("offline"));
    await signIn("ar");
    queryClient.setQueryData(authKeys.me(), null);
    queryClient.clear();
    await signIn("ar");

    expect(update.mock.calls).toEqual([["en"], ["en"]]);
  });

  it("makes no call in demo mode", async () => {
    stop();
    env.NEXT_PUBLIC_DEMO_MODE = true;
    stop = startLanguageSync(queryClient);
    choose("en");
    await signIn("ar");

    expect(update).not.toHaveBeenCalled();
  });
});
