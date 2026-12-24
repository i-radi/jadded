import { describe, expect, it, vi } from "vitest";
import { geoApi } from "@/features/geo/api/geo-api";

vi.mock("@/config/env", () => ({ env: { NEXT_PUBLIC_DEMO_MODE: true } }));

describe("demo geo catalog", () => {
  it("lists the nine Borg El Arab neighbourhoods, then the general row", async () => {
    const [alexandria] = await geoApi.getGeoCatalog();
    const districts = [...(alexandria?.districts ?? [])].sort(
      (a, b) => a.displayOrder - b.displayOrder
    );

    expect(districts.slice(0, 10).map((d) => d.slug)).toEqual([
      "borg-first-district",
      "borg-second-district",
      "borg-14-buildings",
      "borg-el-1800",
      "borg-el-1200",
      "borg-ebny-beitak",
      "borg-army-housing",
      "old-borg-el-arab",
      "bahig",
      "new-borg-el-arab",
    ]);
  });
});
