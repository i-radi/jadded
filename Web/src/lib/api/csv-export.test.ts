import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildExportUrl,
  downloadCsv,
  filenameFromDisposition,
} from "@/lib/api/csv-export";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CSV export", () => {
  it("keeps the table's filters and drops paging and empty values", () => {
    const url = buildExportUrl("/admin/users/export", {
      page: 3,
      pageSize: 50,
      search: "a b",
      sortBy: undefined,
      status: "",
      "filters[0].field": "role",
    });

    const parsed = new URL(url, "http://x");
    expect(parsed.pathname).toBe("/api/proxy/admin/users/export");
    expect([...parsed.searchParams]).toEqual([
      ["search", "a b"],
      ["filters[0].field", "role"],
    ]);
  });

  it("reads the file name", () => {
    expect(
      filenameFromDisposition('attachment; filename="jadded-users-1.csv"')
    ).toBe("jadded-users-1.csv");
    expect(filenameFromDisposition(null)).toBeNull();
  });

  it("downloads under the server's file name", async () => {
    fetchMock.mockResolvedValue(
      new Response("a", {
        headers: {
          "content-disposition": 'attachment; filename="jadded-users-1.csv"',
        },
      })
    );
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    let name = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      name = this.download;
    });

    await downloadCsv("/admin/users/export", {}, "jadded-users.csv");

    expect(name).toBe("jadded-users-1.csv");
  });

  it("explains an export over the limit with the total", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          success: false,
          error: {
            code: "EXPORT_TOO_LARGE",
            message: "too large",
            details: { total: 12345, limit: 10000 },
          },
        },
        { status: 422 }
      )
    );

    const error = await downloadCsv("/admin/users/export", {}, "x.csv").catch(
      (e: unknown) => e
    );

    expect(getUserFriendlyErrorMessage(error, "en")).toBe(
      "This export has 12,345 rows and the limit is 10,000. Narrow the filters and try again."
    );
  });
});
