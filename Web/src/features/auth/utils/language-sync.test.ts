import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authApi, authKeys } from "@/features/auth/api/auth-api";
import { startLanguageSync } from "@/features/auth/utils/language-sync";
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
  const signIn = async (language: "ar" | "en") => {
    queryClient.setQueryData(authKeys.me(), user(language));
    await flush();
  };
  const toggle = async () => {
    useUiStore.getState().toggleDir();
    await flush();
  };

  beforeEach(() => {
    env.NEXT_PUBLIC_DEMO_MODE = false;
    useUiStore.setState({ dir: "rtl", languageChosen: false });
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

    expect(useUiStore.getState()).toMatchObject({
      dir: "ltr",
      languageChosen: false,
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("pushes an explicit choice that differs, once", async () => {
    useUiStore.getState().setDir("ltr");
    await signIn("ar");
    await signIn("ar"); // stale refetch

    expect(update.mock.calls).toEqual([["en"]]);
    expect(useUiStore.getState().dir).toBe("ltr");
  });

  it("makes no request when already in sync", async () => {
    useUiStore.getState().setDir("ltr");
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
    expect(useUiStore.getState().dir).toBe("ltr");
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
    useUiStore.getState().setDir("ltr");
    await signIn("ar");

    expect(update).not.toHaveBeenCalled();
  });
});
