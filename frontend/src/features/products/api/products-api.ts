import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import type { Product, ProductFilters } from "@/features/products/types";

export const DEMO_PRODUCTS: Product[] = [
  {
    id: "prod-01",
    sku: "EL-4K-MON",
    name: "UltraSharp 27\" 4K USB-C Display",
    description:
      "Color-accurate IPS panel with 90W power delivery and ultra-thin bezels for focused engineering.",
    category: "Electronics",
    price: 549,
    currency: "USD",
    rating: 4.9,
    reviewCount: 214,
    inStock: true,
    badge: "Best Seller",
  },
  {
    id: "prod-02",
    sku: "WS-MECH-75",
    name: "Tactile 75% Mechanical Keyboard",
    description:
      "Hot-swappable aluminum frame keyboard with wireless multi-device switching and quiet tactile switches.",
    category: "Workspace",
    price: 169,
    currency: "USD",
    rating: 4.8,
    reviewCount: 142,
    inStock: true,
    badge: "New",
  },
  {
    id: "prod-03",
    sku: "AU-ANC-PRO",
    name: "Studio ANC Wireless Headphones",
    description:
      "Adaptive active noise cancellation with 40-hour battery life and crystal-clear beamforming mics.",
    category: "Audio",
    price: 299,
    currency: "USD",
    rating: 4.7,
    reviewCount: 318,
    inStock: true,
  },
  {
    id: "prod-04",
    sku: "AC-HUB-11",
    name: "Thunderbolt 4 Pro Dock",
    description:
      "Single-cable desktop docking with dual 4K display output, 2.5Gb Ethernet, and SD UHS-II reader.",
    category: "Accessories",
    price: 219,
    currency: "USD",
    rating: 4.6,
    reviewCount: 89,
    inStock: true,
  },
  {
    id: "prod-05",
    sku: "WS-DESK-MAT",
    name: "Merino Wool & Leather Desk Mat",
    description:
      "Structured workspace mat designed to organize peripherals and soften typing acoustics.",
    category: "Workspace",
    price: 79,
    currency: "USD",
    rating: 4.8,
    reviewCount: 64,
    inStock: true,
  },
  {
    id: "prod-06",
    sku: "AU-MIC-USB",
    name: "Broadcast Dynamic USB-C Microphone",
    description:
      "Zero-latency monitoring and warm vocal clarity built for standups, demos, and podcasts.",
    category: "Audio",
    price: 189,
    currency: "USD",
    rating: 4.9,
    reviewCount: 112,
    inStock: false,
    badge: "Restocking",
  },
];

export async function fetchProducts(
  filters: ProductFilters = {}
): Promise<Product[]> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    const query = filters.search?.trim().toLowerCase() ?? "";
    return DEMO_PRODUCTS.filter((item) => {
      const matchesCategory =
        !filters.category ||
        filters.category === "All" ||
        item.category === filters.category;
      const matchesSearch =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.sku.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }

  return apiClient.get<Product[]>("/products", {
    query: {
      category:
        filters.category && filters.category !== "All"
          ? filters.category
          : undefined,
      search: filters.search?.trim() || undefined,
    },
  });
}
