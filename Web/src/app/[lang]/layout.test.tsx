import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const route = vi.hoisted(() => ({ lang: "ar" }));
vi.mock("next/root-params", () => ({ lang: async () => route.lang }));
vi.mock("next/font/google", () => {
  const font = () => ({ variable: "font" });
  return { Inter: font, Geist_Mono: font, IBM_Plex_Sans_Arabic: font };
});
vi.mock("../globals.css", () => ({}));
vi.mock("@/config/env", () => ({
  env: { SITE_URL: "https://jadded.test", NEXT_PUBLIC_APP_ENV: "development" },
}));

import RootLayout, {
  generateMetadata,
  generateStaticParams,
} from "@/app/[lang]/layout";

type HtmlProps = ReactElement<{ lang: string; dir: string }>;

describe("root layout", () => {
  it.each([
    ["ar", "rtl", "ar_EG"],
    ["en", "ltr", "en_GB"],
  ])("renders %s from the server", async (lang, dir, locale) => {
    route.lang = lang;

    const html = (await RootLayout({ children: null })) as HtmlProps;

    expect(html.type).toBe("html");
    expect(html.props).toMatchObject({ lang, dir });
    expect((await generateMetadata()).openGraph).toMatchObject({ locale });
  });

  it("prerenders both languages", () => {
    expect(generateStaticParams()).toEqual([{ lang: "ar" }, { lang: "en" }]);
  });

  it("answers 404 for anything else", async () => {
    route.lang = "favicon.png";

    await expect(RootLayout({ children: null })).rejects.toThrow();
  });
});
