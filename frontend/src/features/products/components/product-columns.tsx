import type { ColumnDef } from "@tanstack/react-table";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { brandConfig } from "@/config/brand";
import type { Product } from "@/features/products/types";

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat(brandConfig.defaultLocale, {
    style: "currency",
    currency: currency || brandConfig.defaultCurrency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export const productColumns: ColumnDef<Product>[] = [
  {
    accessorKey: "name",
    header: "Product",
    meta: {
      label: "Product",
      filterVariant: "text",
      filterPlaceholder: "Filter name...",
    },
    cell: ({ row }) => (
      <div className="min-w-[180px] text-start">
        <p className="font-medium text-foreground">{row.original.name}</p>
        {row.original.badge ? (
          <Badge variant="outline" className="mt-1 text-[10px]">
            {row.original.badge}
          </Badge>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: "sku",
    header: "SKU",
    meta: {
      label: "SKU",
      filterVariant: "text",
      filterPlaceholder: "Filter SKU...",
    },
    cell: ({ row }) => (
      <span className="font-mono text-xs text-muted-foreground">
        {row.original.sku}
      </span>
    ),
  },
  {
    accessorKey: "category",
    header: "Category",
    meta: {
      label: "Category",
      filterVariant: "select",
      filterOptions: [
        { label: "Electronics", value: "Electronics" },
        { label: "Workspace", value: "Workspace" },
        { label: "Audio", value: "Audio" },
        { label: "Accessories", value: "Accessories" },
      ],
    },
    cell: ({ row }) => (
      <Badge variant="secondary">{row.original.category}</Badge>
    ),
  },
  {
    accessorKey: "price",
    header: "Price",
    meta: {
      label: "Price",
      filterVariant: "numberRange",
      align: "end",
    },
    cell: ({ row }) => (
      <span className="font-semibold tabular-nums">
        {formatCurrency(row.original.price, row.original.currency)}
      </span>
    ),
  },
  {
    accessorKey: "rating",
    header: "Rating",
    meta: {
      label: "Rating",
      filterVariant: "numberRange",
    },
    cell: ({ row }) => (
      <div className="inline-flex items-center gap-1 text-xs">
        <Star className="size-3.5 fill-current text-primary" />
        <span className="font-medium tabular-nums">
          {row.original.rating.toFixed(1)}
        </span>
        <span className="text-muted-foreground tabular-nums">
          ({row.original.reviewCount})
        </span>
      </div>
    ),
  },
  {
    accessorKey: "inStock",
    header: "Availability",
    meta: {
      label: "Availability",
      filterVariant: "boolean",
    },
    cell: ({ row }) =>
      row.original.inStock ? (
        <Badge variant="success">In stock</Badge>
      ) : (
        <Badge variant="destructive">Out of stock</Badge>
      ),
  },
];
