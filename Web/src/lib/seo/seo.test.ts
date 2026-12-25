// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildProductJsonLd, serializeJsonLd } from "@/lib/seo/json-ld";
import { parseLandingPath, landingPath } from "@/lib/seo/landing-paths";
import { pageMetadata } from "@/lib/seo/metadata";
import { redactPhones } from "@/lib/seo/redact-phones";
import { buildRobots } from "@/lib/seo/robots";
import { buildSitemapIndex, buildUrlSet } from "@/lib/seo/sitemap";

const arabicDigits = (value: string) =>
  value.replace(/\d/g, (d) => String.fromCharCode(0x660 + Number(d)));

describe("phone redaction", () => {
  it.each([
    "01012345678",
    "010 1234 5678",
    "010-1234-5678",
    "+20 10 1234 5678",
    "+201012345678",
    "00201012345678",
    "201012345678",
    "03 4861234",
    arabicDigits("01112345678"),
    arabicDigits("012 3456 7890"),
  ])("removes %s", (phone) => {
    expect(redactPhones(`call ${phone} now`)).toBe("call now");
  });

  it.each([
    "price 14500 EGP",
    "model RT46K6000",
    "450 liters, 2019",
    "serial 9901012345678",
    "size 120 x 60",
  ])("keeps %s", (text) => {
    expect(redactPhones(text)).toBe(text);
  });
});

describe("product JSON-LD", () => {
  const data = buildProductJsonLd({
    url: "https://jadded.test/listings/1",
    title: "Fridge </script> 01012345678",
    description: "Call 010 1234 5678",
    priceEgp: 100,
    condition: "UsedGood",
    category: "Fridges",
    images: [],
  });

  it("has an offer in EGP and no seller or phone", () => {
    expect(data.offers).toMatchObject({
      price: 100,
      priceCurrency: "EGP",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/UsedCondition",
    });
    const json = JSON.stringify(data);
    expect(json).not.toContain("seller");
    expect(json).not.toContain("5678");
  });

  it("cannot close its script element", () => {
    expect(serializeJsonLd(data)).not.toContain("<");
  });
});

describe("robots", () => {
  const base = { origin: "https://jadded.test", localMedia: false };

  it("blocks everything outside production", () => {
    expect(buildRobots({ ...base, isProduction: false })).toEqual({
      rules: { userAgent: "*", disallow: "/" },
    });
  });

  it("protects private paths and names the sitemap", () => {
    const robots = buildRobots({ ...base, isProduction: true });
    expect(robots.sitemap).toBe("https://jadded.test/sitemap.xml");
    expect(robots.rules).toMatchObject({ allow: "/" });
    expect(JSON.stringify(robots.rules)).toContain("/my-listings");
    expect(
      buildRobots({ ...base, isProduction: true, localMedia: true }).rules
    ).toMatchObject({ allow: ["/", "/api/proxy/listings/media"] });
  });
});

describe("sitemaps", () => {
  it("splits listings into pages of 5000", () => {
    const xml = buildSitemapIndex("https://jadded.test", 5001);
    expect(xml).toContain("/sitemaps/pages.xml");
    expect(xml).toContain("/sitemaps/listings-2.xml");
    expect(xml).not.toContain("listings-3");
  });

  it("escapes addresses and skips bad dates", () => {
    const xml = buildUrlSet("https://jadded.test", [
      { path: "/a?b&c", lastModified: "nope" },
    ]);
    expect(xml).toContain("/a?b&amp;c");
    expect(xml).not.toContain("lastmod");
  });
});

describe("landing paths", () => {
  it.each([
    ["/c/fridges", { category: "fridges", district: undefined }],
    ["/a/smouha", { category: undefined, district: "smouha" }],
    ["/c/fridges/a/smouha", { category: "fridges", district: "smouha" }],
  ])("reads %s and writes it back", (path, slugs) => {
    expect(parseLandingPath(path)).toEqual(slugs);
    expect(landingPath(slugs)).toBe(path);
  });

  it("ignores other paths", () => {
    expect(parseLandingPath("/about")).toBeNull();
    expect(parseLandingPath("/c/x/y")).toBeNull();
  });
});

describe("page metadata", () => {
  it("marks empty landing pages noindex and always has an image", () => {
    const metadata = pageMetadata({
      title: "t",
      description: "d",
      path: "/c/x",
      lang: "ar",
      noindex: true,
    });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.alternates).toEqual({ canonical: "/c/x" });
    expect(metadata.openGraph).toMatchObject({
      images: [{ url: "/og-default.png" }],
    });
  });
});
