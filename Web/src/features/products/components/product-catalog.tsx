"use client";

import { useMemo, useState } from "react";
import { LayoutGrid, Plus, Search, Table2 } from "lucide-react";
import {
  DataTable,
  useUrlDataTableState,
} from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductCard } from "@/features/products/components/product-card";
import { getProductColumns } from "@/features/products/components/product-columns";
import { ProductFormDialog } from "@/features/products/components/product-form-dialog";
import {
  useDeleteProduct,
  useProducts,
  useProductsPaged,
} from "@/features/products/hooks/use-products";
import { toast } from "sonner";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import type { Product, ProductCategory } from "@/features/products/types";

const CATEGORIES: ProductCategory[] = [
  "All",
  "Electronics",
  "Workspace",
  "Audio",
  "Accessories",
];

function ProductGridSkeleton() {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="h-80 animate-pulse rounded-xl border border-border bg-muted/40"
        />
      ))}
    </div>
  );
}

function ProductTableView({
  onEdit,
  onDelete,
}: {
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
}) {
  const { queryState, setQueryState } = useUrlDataTableState({ pageSize: 6 });
  const pagedQuery = useProductsPaged(queryState);
  const columns = useMemo(
    () => getProductColumns({ onEdit, onDelete }),
    [onEdit, onDelete]
  );

  return (
    <DataTable<Product, unknown>
      mode="server"
      columns={columns}
      data={pagedQuery.data?.items ?? []}
      totalCount={pagedQuery.data?.totalCount ?? 0}
      queryState={queryState}
      onQueryChange={setQueryState}
      isLoading={pagedQuery.isLoading}
      isFetching={pagedQuery.isFetching}
      isError={pagedQuery.isError}
      onRetry={() => pagedQuery.refetch()}
      pageSizeOptions={[6, 10, 20, 50]}
      defaultPageSize={6}
      globalSearchPlaceholder="Search products, SKU, description..."
      getRowId={(row) => row.id}
    />
  );
}

export function ProductCatalog() {
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [category, setCategory] = useState<ProductCategory>("All");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const deleteMutation = useDeleteProduct();

  const { data: products, isLoading, isError, refetch } = useProducts({
    category,
    search,
  });

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setDialogOpen(true);
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    setDialogOpen(true);
  };

  const handleDelete = async (product: Product) => {
    try {
      await deleteMutation.mutateAsync(product.id);
    } catch (error) {
      toast.error(getUserFriendlyErrorMessage(error));
    }
  };

  return (
    <section aria-label="Product catalog" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Catalog Explorer
          </h2>
          <p className="text-sm text-muted-foreground">
            Switch between Storefront Cards and the Generic DataTable with
            per-column filters &amp; pagination.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={handleOpenCreate} className="h-9">
            <Plus className="size-4" />
            <span>New Product</span>
          </Button>

          <div
            role="group"
            aria-label="Catalog view mode"
            className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-1"
          >
            <Button
              size="sm"
              variant={viewMode === "cards" ? "default" : "ghost"}
              onClick={() => setViewMode("cards")}
              className="h-8"
            >
              <LayoutGrid className="size-4" />
              <span>Cards</span>
            </Button>
            <Button
              size="sm"
              variant={viewMode === "table" ? "default" : "ghost"}
              onClick={() => setViewMode("table")}
              className="h-8"
            >
              <Table2 className="size-4" />
              <span>Table</span>
            </Button>
          </div>
        </div>
      </div>

      {viewMode === "table" ? (
        <ProductTableView onEdit={handleEdit} onDelete={handleDelete} />
      ) : (
        <>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORIES.map((item) => (
                <Button
                  key={item}
                  size="sm"
                  variant={category === item ? "default" : "outline"}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </Button>
              ))}
            </div>

            <div className="relative w-full md:max-w-xs">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products or SKU..."
                className="ps-9"
                aria-label="Search products"
              />
            </div>
          </div>

          {isLoading ? (
            <ProductGridSkeleton />
          ) : isError ? (
            <ErrorState
              title="Could not load products"
              description="Check your backend connection or retry fetching the catalog."
              onRetry={() => refetch()}
            />
          ) : !products || products.length === 0 ? (
            <EmptyState
              title="No matching products"
              description="Try selecting a different category or clearing your search query."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setCategory("All");
                    setSearch("");
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </>
      )}

      <ProductFormDialog
        open={dialogOpen}
        product={editingProduct}
        onClose={() => {
          setDialogOpen(false);
          setEditingProduct(null);
        }}
      />
    </section>
  );
}
