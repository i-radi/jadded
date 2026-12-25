import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/shared/data-table";
import type { ReactElement, ReactNode } from "react";
import { LanguageProvider } from "@/lib/i18n/language-context";

interface RowItem {
  id: string;
  name: string;
  category: string;
  inStock: boolean;
}

const COLUMNS: ColumnDef<RowItem>[] = [
  {
    accessorKey: "name",
    header: "Name",
    meta: {
      label: "Name",
      filterVariant: "text",
      filterPlaceholder: "Filter name...",
    },
  },
  {
    accessorKey: "category",
    header: "Category",
    meta: {
      label: "Category",
      filterVariant: "select",
      filterOptions: [
        { label: "Audio", value: "Audio" },
        { label: "Workspace", value: "Workspace" },
      ],
    },
  },
  {
    accessorKey: "inStock",
    header: "In Stock",
    meta: {
      label: "In Stock",
      filterVariant: "boolean",
    },
    cell: ({ row }) => (row.original.inStock ? "Yes" : "No"),
  },
];

const ROWS: RowItem[] = [
  { id: "1", name: "ANC Headphones", category: "Audio", inStock: true },
  { id: "2", name: "Desk Mat", category: "Workspace", inStock: false },
];

const english = ({ children }: { children: ReactNode }) => (
  <LanguageProvider lang="en">{children}</LanguageProvider>
);
const renderEnglish = (ui: ReactElement) => render(ui, { wrapper: english });

describe("Generic DataTable", () => {
  it("renders rows and per-column filter controls", () => {
    renderEnglish(<DataTable columns={COLUMNS} data={ROWS} />);

    expect(screen.getByText("ANC Headphones")).toBeInTheDocument();
    expect(screen.getByText("Desk Mat")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter Category")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter In Stock")).toBeInTheDocument();
  });

  it("filters rows using per-column select filter", () => {
    renderEnglish(<DataTable columns={COLUMNS} data={ROWS} />);

    const categorySelect = screen.getByLabelText("Filter Category");
    fireEvent.change(categorySelect, { target: { value: "Audio" } });

    expect(screen.getByText("ANC Headphones")).toBeInTheDocument();
    expect(screen.queryByText("Desk Mat")).not.toBeInTheDocument();
  });

  it("renders empty state when data is empty and error state with retry callback", () => {
    const { rerender } = renderEnglish(
      <DataTable
        columns={COLUMNS}
        data={[]}
        emptyTitle="Nothing here"
        emptyDescription="Add a record."
      />
    );
    expect(screen.getByText("Nothing here")).toBeInTheDocument();

    const onRetry = vi.fn();
    rerender(
      <DataTable
        columns={COLUMNS}
        data={[]}
        isError
        errorMessage="Backend unreachable"
        onRetry={onRetry}
      />
    );
    expect(screen.getByText("Backend unreachable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
