export type ProductCategory =
  | "All"
  | "Electronics"
  | "Workspace"
  | "Accessories"
  | "Audio";

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: Exclude<ProductCategory, "All">;
  price: number;
  currency: string;
  rating: number;
  reviewCount: number;
  inStock: boolean;
  badge?: string;
}

export interface ProductFilters {
  category?: ProductCategory;
  search?: string;
}
