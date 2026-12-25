import { describe, expect, it } from "vitest";
import {
  FEED_PAGE_SIZE,
  buildFeedQuery,
  countActiveFeedFilters,
  feedSearchParams,
  radiusToParam,
  resolveFeedRadius,
  resolveIndividualsOnly,
  type FeedFilterState,
  type FeedGeoScope,
} from "@/features/listings/schemas/feed-search-params";

const NO_FILTERS: FeedFilterState = {
  individuals: false,
  category: null,
  condition: null,
  minPrice: null,
  maxPrice: null,
  radius: null,
  sort: null,
  hasVideo: null,
  q: "",
  page: 1,
};

const NO_GEO: FeedGeoScope = {
  governorateId: null,
  districtId: null,
  radiusKm: null,
};

const SMOUHA: FeedGeoScope = {
  governorateId: "gov-alex",
  districtId: "dist-smouha",
  radiusKm: null,
};

describe("feedSearchParams (URL parsers)", () => {
  it("parses valid values", () => {
    expect(feedSearchParams.individuals.parse("true")).toBe(true);
    expect(feedSearchParams.condition.parse("NeedsMaintenance")).toBe(
      "NeedsMaintenance"
    );
    expect(feedSearchParams.radius.parse("10")).toBe("10");
    expect(feedSearchParams.radius.parse("all")).toBe("all");
    expect(feedSearchParams.minPrice.parse("1500")).toBe(1500);
    expect(feedSearchParams.page.parse("3")).toBe(3);
  });

  it("rejects values the API would answer with 422", () => {
    expect(feedSearchParams.condition.parse("Broken")).toBeNull();
    expect(feedSearchParams.radius.parse("5")).toBeNull();
    expect(feedSearchParams.minPrice.parse("abc")).toBeNull();
  });

  it("has guest-friendly defaults", () => {
    // No URL default for individuals: see `resolveIndividualsOnly`.
    expect(feedSearchParams.individuals.parse("false")).toBe(false);
    expect(feedSearchParams.q.defaultValue).toBe("");
    expect(feedSearchParams.page.defaultValue).toBe(1);
  });
});

describe("resolveFeedRadius", () => {
  it("is always full governorate when no district is chosen", () => {
    expect(resolveFeedRadius("10", NO_GEO)).toBeNull();
    expect(
      resolveFeedRadius("0", { ...NO_GEO, governorateId: "gov-alex", radiusKm: 25 })
    ).toBeNull();
  });

  it("prefers the URL filter, then the saved geo radius", () => {
    expect(resolveFeedRadius("0", { ...SMOUHA, radiusKm: 25 })).toBe(0);
    expect(resolveFeedRadius("all", { ...SMOUHA, radiusKm: 25 })).toBeNull();
    expect(resolveFeedRadius(null, { ...SMOUHA, radiusKm: 25 })).toBe(25);
    expect(resolveFeedRadius(null, SMOUHA)).toBeNull();
  });

  it("round-trips to the select value", () => {
    expect(radiusToParam(null)).toBe("all");
    expect(radiusToParam(0)).toBe("0");
    expect(radiusToParam(25)).toBe("25");
  });
});

describe("buildFeedQuery", () => {
  it("sends only paging when nothing is selected (API defaults to Alexandria)", () => {
    expect(buildFeedQuery(NO_FILTERS, NO_GEO)).toEqual({
      governorateId: undefined,
      districtId: undefined,
      radiusKm: undefined,
      categoryId: undefined,
      condition: undefined,
      minPrice: undefined,
      maxPrice: undefined,
      individualsOnly: undefined,
      search: undefined,
      page: 1,
      pageSize: FEED_PAGE_SIZE,
    });
  });

  it("maps every filter onto the frozen query contract", () => {
    const query = buildFeedQuery(
      {
        individuals: true,
        category: "cat-fridges",
        condition: "NeedsMaintenance",
        minPrice: 500,
        maxPrice: 4000,
        radius: "0",
        sort: "price_asc",
        hasVideo: true,
        q: "  توشيبا  ",
        page: 2,
      },
      SMOUHA
    );
    expect(query).toMatchObject({
      governorateId: "gov-alex",
      districtId: "dist-smouha",
      radiusKm: 0,
      categoryId: "cat-fridges",
      condition: "NeedsMaintenance",
      minPrice: 500,
      maxPrice: 4000,
      individualsOnly: true,
      search: "توشيبا",
      sort: "price_asc",
      hasVideo: true,
      page: 2,
    });
  });

  it("drops the radius when there is no origin district", () => {
    const query = buildFeedQuery(
      { ...NO_FILTERS, radius: "10" },
      { governorateId: "gov-alex", districtId: null, radiusKm: 25 }
    );
    expect(query.radiusKm).toBeUndefined();
    expect(query.governorateId).toBe("gov-alex");
  });

  it("swaps an inverted price range and ignores negative prices", () => {
    const swapped = buildFeedQuery(
      { ...NO_FILTERS, minPrice: 9000, maxPrice: 1000 },
      NO_GEO
    );
    expect(swapped.minPrice).toBe(1000);
    expect(swapped.maxPrice).toBe(9000);

    const negative = buildFeedQuery(
      { ...NO_FILTERS, minPrice: -5, maxPrice: 300 },
      NO_GEO
    );
    expect(negative.minPrice).toBeUndefined();
    expect(negative.maxPrice).toBe(300);
  });

  it("caps the search term at 100 characters and normalizes the page", () => {
    const query = buildFeedQuery(
      { ...NO_FILTERS, q: "x".repeat(150), page: 0 },
      NO_GEO
    );
    expect(query.search).toHaveLength(100);
    expect(query.page).toBe(1);
  });
});

describe("feed sort (STORY-061)", () => {
  it("parses the four values only", () => {
    for (const value of ["nearest", "newest", "price_asc", "price_desc"]) {
      expect(feedSearchParams.sort.parse(value)).toBe(value);
    }
    expect(feedSearchParams.sort.parse("cheapest")).toBeNull();
  });

  it("never sends the default, sends the others", () => {
    for (const sort of [null, "nearest"] as const) {
      expect(buildFeedQuery({ ...NO_FILTERS, sort }, NO_GEO).sort).toBeUndefined();
    }
    expect(
      buildFeedQuery({ ...NO_FILTERS, sort: "newest" }, NO_GEO).sort
    ).toBe("newest");
  });

  it("is not counted as an active filter", () => {
    expect(countActiveFeedFilters({ ...NO_FILTERS, sort: "price_desc" })).toBe(0);
  });
});

describe("countActiveFeedFilters", () => {
  it("counts only filters that differ from the defaults", () => {
    expect(countActiveFeedFilters(NO_FILTERS)).toBe(0);
    expect(
      countActiveFeedFilters({
        ...NO_FILTERS,
        individuals: true,
        q: "  ",
        maxPrice: 100,
        page: 4,
      })
    ).toBe(2);
  });
});

describe("resolveIndividualsOnly (R6)", () => {
  it("applies the server default only when the visitor never chose", () => {
    expect(resolveIndividualsOnly(null, null, true)).toBe(true);
    expect(resolveIndividualsOnly(null, null, false)).toBe(false);
    expect(resolveIndividualsOnly(null, false, true)).toBe(false);
    expect(resolveIndividualsOnly(null, true, false)).toBe(true);
  });

  it("lets an explicit URL value win, including off", () => {
    expect(resolveIndividualsOnly(false, true, true)).toBe(false);
    expect(resolveIndividualsOnly(true, false, false)).toBe(true);
  });
});
