import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { env } from "@/config/env";
import { ProductCatalog } from "@/features/products";

function CatalogFallback() {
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

export default function HomePage() {
  return (
    <div className="container mx-auto space-y-10 px-4 py-10">
      <section className="rounded-2xl border border-border bg-card p-8 text-start shadow-xs sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">E-Commerce Catalog</Badge>
          {env.NEXT_PUBLIC_DEMO_MODE ? (
            <Badge variant="outline">Demo Mode Active</Badge>
          ) : null}
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Discover curated products built for modern workspaces
        </h1>
        <p className="mt-3 max-w-2xl text-base text-muted-foreground">
          Browse our featured catalog below. Filter by category or search by
          product name and SKU, or switch to the Table view for per-column
          filtering and pagination backed by our standard query contract.
        </p>
      </section>

      <Suspense fallback={<CatalogFallback />}>
        <ProductCatalog />
      </Suspense>
    </div>
  );
}
