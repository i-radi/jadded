import { describe, expect, it } from "vitest";
import {
  applyClientSideQuery,
  buildColumnFilterRules,
  serializeTableQueryParams,
  type DataTableQueryParams,
} from "@/lib/table/table-contract";

interface SampleItem {
  id: string;
  name: string;
  category: string;
  price: number;
  inStock: boolean;
}

const SAMPLE_ITEMS: SampleItem[] = [
  { id: "1", name: "Studio Monitor", category: "Audio", price: 350, inStock: true },
  { id: "2", name: "Mechanical Keyboard", category: "Workspace", price: 169, inStock: true },
  { id: "3", name: "USB-C Microphone", category: "Audio", price: 189, inStock: false },
  { id: "4", name: "4K Display", category: "Electronics", price: 549, inStock: true },
];

describe("table-contract", () => {
  it("serializes query params into ASP.NET Core [FromQuery] keys", () => {
    const params: DataTableQueryParams = {
      page: 2,
      pageSize: 20,
      search: "studio",
      sortBy: "price",
      sortDir: "desc",
      filters: [
        { field: "category", operator: "eq", value: "Audio" },
        { field: "price", operator: "between", value: "100", valueTo: "400" },
      ],
    };

    expect(serializeTableQueryParams(params)).toEqual({
      page: 2,
      pageSize: 20,
      search: "studio",
      sortBy: "price",
      sortDir: "desc",
      "filters[0].field": "category",
      "filters[0].operator": "eq",
      "filters[0].value": "Audio",
      "filters[1].field": "price",
      "filters[1].operator": "between",
      "filters[1].value": "100",
      "filters[1].valueTo": "400",
    });
  });

  it("builds ColumnFilterRule[] from text, select, boolean, and numberRange variants", () => {
    const rules = buildColumnFilterRules(
      [
        { id: "name", value: "desk" },
        { id: "category", value: "Workspace" },
        { id: "inStock", value: "true" },
        { id: "price", value: ["100", ""] },
        { id: "rating", value: ["", "4.8"] },
        { id: "weight", value: ["2", "5"] },
      ],
      {
        name: { filterVariant: "text" },
        category: { filterVariant: "select" },
        inStock: { filterVariant: "boolean" },
        price: { filterVariant: "numberRange" },
        rating: { filterVariant: "numberRange" },
        weight: { filterVariant: "numberRange" },
      }
    );

    expect(rules).toEqual([
      { field: "name", operator: "contains", value: "desk" },
      { field: "category", operator: "eq", value: "Workspace" },
      { field: "inStock", operator: "eq", value: "true" },
      { field: "price", operator: "gte", value: "100" },
      { field: "rating", operator: "lte", value: "4.8" },
      { field: "weight", operator: "between", value: "2", valueTo: "5" },
    ]);
  });

  it("executes filtering, sorting, and pagination via applyClientSideQuery", () => {
    const result = applyClientSideQuery(SAMPLE_ITEMS, {
      page: 1,
      pageSize: 1,
      sortBy: "price",
      sortDir: "desc",
      filters: [{ field: "category", operator: "eq", value: "Audio" }],
    });

    expect(result.totalCount).toBe(2);
    expect(result.totalPages).toBe(2);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.id).toBe("1");
  });
});
