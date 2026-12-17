import { Suspense } from "react";
import { HomeHero } from "@/components/shared/home-hero";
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
      <HomeHero />

      <div id="catalog-section">
        <Suspense fallback={<CatalogFallback />}>
          <ProductCatalog />
        </Suspense>
      </div>
    </div>
  );
}
