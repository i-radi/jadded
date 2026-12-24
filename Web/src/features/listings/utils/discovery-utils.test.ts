import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import {
  buildListingPath,
  buildLoginRedirectUrl,
  buildWhatsAppShareUrl,
  findCategoryById,
  formatDistanceBadge,
  formatPriceEgp,
  getSellerBadge,
  getTotalPages,
  isWhatsAppUrl,
  parseCategoryAttributeFields,
  parseListingAttributes,
  sortListingPhotos,
  toAbsoluteUrl,
  toTelHref,
} from "@/features/listings/utils/discovery-utils";

const ar = createTranslator("ar");
const en = createTranslator("en");

describe("getSellerBadge", () => {
  it("uses the contract wording for each seller type", () => {
    expect(ar(getSellerBadge("Individual", false).labelKey)).toBe(
      "فرد — من بيت لبيت"
    );
    expect(ar(getSellerBadge("Merchant", true).labelKey)).toBe("تاجر موثّق");
    expect(ar(getSellerBadge("Merchant", false).labelKey)).toBe("تاجر");
  });

  it("never shows a verified badge for an individual", () => {
    expect(getSellerBadge("Individual", true).labelKey).toBe(
      "discover.sellerIndividual"
    );
  });
});

describe("formatDistanceBadge", () => {
  it("formats the badge in both languages", () => {
    expect(formatDistanceBadge(4.2, ar)).toBe("~4 كم منك");
    expect(formatDistanceBadge(4.2, en)).toBe("~4 km away");
    expect(formatDistanceBadge(0.4, en)).toBe("~0.4 km away");
  });

  it("hides the badge without an origin district and labels the same district", () => {
    expect(formatDistanceBadge(null, en)).toBeNull();
    expect(formatDistanceBadge(undefined, en)).toBeNull();
    expect(formatDistanceBadge(0, en)).toBe("In your district");
  });
});

describe("price and paging helpers", () => {
  it("formats EGP prices with Latin digits", () => {
    expect(formatPriceEgp(14500)).toBe("14,500");
    expect(formatPriceEgp(999.5)).toBe("999.5");
  });

  it("derives total pages from PagedResult (no totalPages in the contract)", () => {
    expect(getTotalPages(0, 20)).toBe(1);
    expect(getTotalPages(20, 20)).toBe(1);
    expect(getTotalPages(21, 20)).toBe(2);
    expect(getTotalPages(5, 0)).toBe(1);
  });
});

describe("listing attributes", () => {
  const schema = JSON.stringify({
    fields: [
      { key: "brand", labelAr: "الماركة", labelEn: "Brand", type: "text" },
      { key: "noFrost", labelAr: "نوفروست", labelEn: "No Frost", type: "boolean" },
    ],
  });
  const fields = parseCategoryAttributeFields(schema);
  const labels = { yes: "Yes", no: "No" };

  it("uses schema labels, schema order and readable values", () => {
    const rows = parseListingAttributes(
      JSON.stringify({ noFrost: true, capacityLiters: 450, brand: "Samsung", note: "" }),
      fields,
      "en",
      labels
    );
    expect(rows).toEqual([
      { key: "brand", label: "Brand", value: "Samsung" },
      { key: "noFrost", label: "No Frost", value: "Yes" },
      { key: "capacityLiters", label: "Capacity Liters", value: "450" },
    ]);
  });

  it("localizes labels in Arabic", () => {
    const rows = parseListingAttributes('{"brand":"LG"}', fields, "ar", labels);
    expect(rows[0]?.label).toBe("الماركة");
  });

  it("tolerates malformed JSON and non-object payloads", () => {
    expect(parseListingAttributes("{oops", fields, "en", labels)).toEqual([]);
    expect(parseListingAttributes("[1,2]", fields, "en", labels)).toEqual([]);
    expect(parseListingAttributes(null, fields, "en", labels)).toEqual([]);
    expect(parseCategoryAttributeFields("not json")).toEqual([]);
    expect(parseCategoryAttributeFields(undefined)).toEqual([]);
  });

  it("finds a nested category", () => {
    const tree = [
      {
        id: "p",
        parentId: null,
        nameAr: "أ",
        nameEn: "A",
        slug: "a",
        attributeSchemaJson: "{}",
        minAllowedPriceEgp: 0,
        subcategories: [
          {
            id: "c",
            parentId: "p",
            nameAr: "ب",
            nameEn: "B",
            slug: "b",
            attributeSchemaJson: schema,
            minAllowedPriceEgp: 0,
          },
        ],
      },
    ];
    expect(findCategoryById(tree, "c")?.nameEn).toBe("B");
    expect(findCategoryById(tree, "missing")).toBeNull();
    expect(findCategoryById(undefined, "c")).toBeNull();
  });
});

describe("sortListingPhotos", () => {
  it("puts the cover first, then follows sortOrder", () => {
    const sorted = sortListingPhotos([
      { id: "a", sortOrder: 0, isCover: false },
      { id: "b", sortOrder: 2, isCover: true },
      { id: "c", sortOrder: 1, isCover: false },
    ]);
    expect(sorted.map((photo) => photo.id)).toEqual(["b", "a", "c"]);
  });
});

describe("link helpers", () => {
  it("builds a login URL that returns to the current page", () => {
    expect(buildLoginRedirectUrl("/listings/abc?x=1")).toBe(
      "/login?redirect=%2Flistings%2Fabc%3Fx%3D1"
    );
  });

  it("never redirects off-site after login", () => {
    expect(buildLoginRedirectUrl("//evil.example")).toBe("/login?redirect=%2F");
    expect(buildLoginRedirectUrl("https://evil.example")).toBe(
      "/login?redirect=%2F"
    );
  });

  it("builds listing, share and tel links", () => {
    expect(buildListingPath("abc")).toBe("/listings/abc");
    const share = buildWhatsAppShareUrl("ثلاجة", "https://jadded.eg/listings/abc");
    expect(share.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(share.split("text=")[1] ?? "")).toBe(
      "ثلاجة\nhttps://jadded.eg/listings/abc"
    );
    expect(toTelHref("+20 101 234 5678")).toBe("tel:+201012345678");
  });

  it("only accepts https WhatsApp links from contact-reveal", () => {
    expect(isWhatsAppUrl("https://wa.me/201012345678?text=hi")).toBe(true);
    expect(isWhatsAppUrl("http://wa.me/201012345678")).toBe(false);
    expect(isWhatsAppUrl("https://wa.me.evil.example/x")).toBe(false);
    expect(isWhatsAppUrl("javascript:alert(1)")).toBe(false);
    expect(isWhatsAppUrl(null)).toBe(false);
  });

  it("makes media paths absolute for OpenGraph", () => {
    expect(toAbsoluteUrl("/api/proxy/listings/media/a.jpg", "https://jadded.eg/")).toBe(
      "https://jadded.eg/api/proxy/listings/media/a.jpg"
    );
    expect(toAbsoluteUrl("https://cdn.jadded.eg/a.jpg", "https://jadded.eg")).toBe(
      "https://cdn.jadded.eg/a.jpg"
    );
  });
});
