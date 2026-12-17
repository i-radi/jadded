import { z } from "zod";

export const productFormSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2, "SKU must be at least 2 characters.")
    .max(64, "SKU must be at most 64 characters."),
  name: z
    .string()
    .trim()
    .min(2, "Product name is required.")
    .max(160, "Product name must be at most 160 characters."),
  description: z
    .string()
    .max(1000, "Description must be at most 1000 characters.")
    .optional()
    .default(""),
  category: z.enum(["Electronics", "Workspace", "Audio", "Accessories"]),
  price: z.coerce
    .number()
    .min(0, "Price must be >= 0."),
  currency: z
    .string()
    .trim()
    .min(3)
    .max(8)
    .default("USD"),
  rating: z.coerce
    .number()
    .min(0, "Rating must be between 0 and 5.")
    .max(5, "Rating must be between 0 and 5.")
    .default(4.5),
  reviewCount: z.coerce
    .number()
    .int()
    .min(0)
    .default(0),
  inStock: z.boolean().default(true),
  badge: z.string().max(40).optional().default(""),
});

export type ProductFormValues = z.infer<typeof productFormSchema>;
export type ProductFormInput = z.input<typeof productFormSchema>;
