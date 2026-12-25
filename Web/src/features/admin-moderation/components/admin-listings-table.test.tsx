import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const getMock = vi.fn();
const downloadMock = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/api/http-client", () => ({
  apiClient: { get: (...args: unknown[]) => getMock(...args), post: vi.fn() },
}));
vi.mock("@/config/env", () => ({ env: { NEXT_PUBLIC_DEMO_MODE: false } }));
vi.mock("@/lib/api/csv-export", () => ({
  downloadCsv: (...args: unknown[]) => downloadMock(...args),
}));

import { AdminListingsTable } from "@/features/admin-moderation/components/admin-listings-table";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { en } from "@/lib/i18n";

const row = (id: string, status: string) => ({
  id,
  title: `Listing ${id}`,
  priceEgp: 100,
  status,
  sellerId: "s",
  sellerName: "Seller",
  sellerEmail: "s@x.eg",
  openReportsCount: 0,
  createdAt: "2026-12-01T00:00:00Z",
});

function renderTable(searchParams: string) {
  return render(
    <LanguageProvider lang="en">
      <NuqsTestingAdapter searchParams={searchParams} hasMemory>
        <QueryClientProvider
          client={
            new QueryClient({ defaultOptions: { queries: { retry: false } } })
          }
        >
          <AdminListingsTable />
        </QueryClientProvider>
      </NuqsTestingAdapter>
    </LanguageProvider>
  );
}

beforeEach(() => {
  getMock.mockReset();
  getMock.mockResolvedValue({
    items: [row("a", "Approved"), row("b", "Rejected")],
    totalCount: 2,
  });
});

describe("admin listings table (R52)", () => {
  it("offers takedown only for live or suspended rows, and view for all", async () => {
    renderTable("");

    expect(await screen.findByText("Listing b")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: en["adminListings.view"] })
    ).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: en["takedown.action"] })
    ).toHaveLength(1);
  });

  it("exports with the same state the table is showing", async () => {
    renderTable("?status=Deleted&search=sofa&page=2");
    await screen.findByText("Listing a");

    fireEvent.click(screen.getByRole("button", { name: en["export.csv"] }));

    const listQuery = getMock.mock.calls[0]?.[1].query;
    expect(downloadMock).toHaveBeenCalledWith(
      "/admin/listings/export",
      listQuery,
      "jadded-listings.csv"
    );
    expect(listQuery).toMatchObject({ status: "Deleted", search: "sofa" });
    expect(
      screen.queryByRole("button", { name: en["takedown.action"] })
    ).not.toBeInTheDocument();
  });

  it("clears the status select on reset", async () => {
    renderTable("?status=Sold");
    await screen.findByText("Listing a");
    const select = screen.getByRole("combobox", {
      name: en["adminModeration.colStatus"],
    });
    expect(select).toHaveValue("Sold");

    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(en["table.resetFilters"]) })
    );

    await waitFor(() => expect(select).toHaveValue(""));
    await waitFor(() =>
      expect(getMock.mock.calls.at(-1)?.[1].query.status).toBeUndefined()
    );
  });
});
