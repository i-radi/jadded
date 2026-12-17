import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import {
  applyClientSideQuery,
  serializeTableQueryParams,
  type DataTableQueryParams,
} from "@/lib/table/table-contract";
import type { PaginatedResponse } from "@/types/common";
import type { Product, ProductFilters } from "@/features/products/types";

export const DEMO_PRODUCTS: Product[] = [
  {
    id: "prod-01",
    sku: "EL-4K-MON",
    name: 'UltraSharp 27" 4K USB-C Display',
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
  {
    id: "prod-07",
    sku: "EL-CAM-4K",
    name: "HDR Studio Webcam 4K",
    description:
      "Large Sony STARVIS sensor webcam with dual-pixel autofocus and privacy shutter for remote teams.",
    category: "Electronics",
    price: 199,
    currency: "USD",
    rating: 4.7,
    reviewCount: 95,
    inStock: true,
  },
  {
    id: "prod-08",
    sku: "WS-ARM-PRO",
    name: "Pneumatic Dual Monitor Arm",
    description:
      "Smooth gas-spring articulating arm supporting up to two 32-inch displays with integrated cable routing.",
    category: "Workspace",
    price: 149,
    currency: "USD",
    rating: 4.6,
    reviewCount: 73,
    inStock: true,
  },
  {
    id: "prod-09",
    sku: "AC-MSE-ERG",
    name: "Precision Wireless Vertical Mouse",
    description:
      "Ergonomic 57-degree wrist angle with MagSpeed scroll wheel and 4000 DPI darkfield tracking.",
    category: "Accessories",
    price: 99,
    currency: "USD",
    rating: 4.5,
    reviewCount: 158,
    inStock: true,
  },
  {
    id: "prod-10",
    sku: "AU-SPK-DESK",
    name: "Compact Reference Studio Monitors",
    description:
      "Balanced near-field desktop speakers with USB-C DAC input and acoustic room calibration switch.",
    category: "Audio",
    price: 349,
    currency: "USD",
    rating: 4.8,
    reviewCount: 54,
    inStock: true,
    badge: "Top Rated",
  },
  {
    id: "prod-11",
    sku: "EL-LIGHT-BAR",
    name: "Asymmetric Monitor Light Bar",
    description:
      "Zero-glare desk illumination with wireless rotary dimmer and adjustable color temperature.",
    category: "Electronics",
    price: 109,
    currency: "USD",
    rating: 4.9,
    reviewCount: 287,
    inStock: true,
  },
  {
    id: "prod-12",
    sku: "AC-GAN-140",
    name: "140W GaN 4-Port Travel Charger",
    description:
      "Compact USB-C PD 3.1 desktop and travel charger capable of powering two laptops simultaneously.",
    category: "Accessories",
    price: 89,
    currency: "USD",
    rating: 4.7,
    reviewCount: 176,
    inStock: false,
    badge: "Restocking",
  },
  {
    id: "prod-13",
    sku: "WS-STAND-AL",
    name: "CNC Aluminum Laptop Riser",
    description:
      "Elevated airflow stand elevating laptops to eye level with non-slip silicone contact pads.",
    category: "Workspace",
    price: 59,
    currency: "USD",
    rating: 4.6,
    reviewCount: 121,
    inStock: true,
  },
  {
    id: "prod-14",
    sku: "EL-SSD-2TB",
    name: "NVMe Rugged Portable SSD 2TB",
    description:
      "2000 MB/s USB 3.2 Gen 2x2 external solid-state drive with IP65 dust and water resistance.",
    category: "Electronics",
    price: 229,
    currency: "USD",
    rating: 4.8,
    reviewCount: 203,
    inStock: true,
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

export async function fetchProductsPaged(
  params: DataTableQueryParams
): Promise<PaginatedResponse<Product>> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    return applyClientSideQuery(DEMO_PRODUCTS, params, [
      "name",
      "sku",
      "description",
      "category",
    ]);
  }

  return apiClient.get<PaginatedResponse<Product>>("/products/paged", {
    query: serializeTableQueryParams(params),
  });
}

export async function fetchProductById(id: string): Promise<Product> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    const found = DEMO_PRODUCTS.find((item) => item.id === id);
    if (!found) {
      throw new Error("Product not found.");
    }
    return found;
  }

  return apiClient.get<Product>(`/products/${id}`);
}

export type CreateProductInput = Omit<Product, "id">;
export type UpdateProductInput = Omit<Product, "id" | "sku">;

export async function createProduct(
  input: CreateProductInput
): Promise<Product> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    const created: Product = {
      ...input,
      id: `prod-${Date.now()}`,
      sku: input.sku.trim().toUpperCase(),
    };
    DEMO_PRODUCTS.unshift(created);
    return created;
  }

  return apiClient.post<Product>("/products", input, {
    headers: {
      "Idempotency-Key": crypto.randomUUID(),
    },
  });
}

export async function updateProduct(
  id: string,
  input: UpdateProductInput
): Promise<Product> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    const idx = DEMO_PRODUCTS.findIndex((item) => item.id === id);
    const existing = DEMO_PRODUCTS[idx];
    if (!existing) {
      throw new Error("Product not found.");
    }
    const updated: Product = {
      ...existing,
      ...input,
      id,
      sku: existing.sku,
    };
    DEMO_PRODUCTS[idx] = updated;
    return updated;
  }

  return apiClient.put<Product>(`/products/${id}`, input);
}

export async function deleteProduct(id: string): Promise<void> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    const idx = DEMO_PRODUCTS.findIndex((item) => item.id === id);
    if (idx !== -1) {
      DEMO_PRODUCTS.splice(idx, 1);
    }
    return;
  }

  await apiClient.delete<void>(`/products/${id}`);
}
