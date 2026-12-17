"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useCreateProduct,
  useUpdateProduct,
} from "@/features/products/hooks/use-products";
import {
  productFormSchema,
  type ProductFormInput,
  type ProductFormValues,
} from "@/features/products/schemas/product-schema";
import type { Product } from "@/features/products/types";
import { toast } from "sonner";
import {
  applyServerValidationErrors,
  getUserFriendlyErrorMessage,
} from "@/lib/errors/error-handler";

interface ProductFormDialogProps {
  open: boolean;
  product?: Product | null;
  onClose: () => void;
}

export function ProductFormDialog({
  open,
  product,
  onClose,
}: ProductFormDialogProps) {
  const isEdit = !!product;
  const createMutation = useCreateProduct();
  const updateMutation = useUpdateProduct();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      sku: "",
      name: "",
      description: "",
      category: "Electronics",
      price: 0,
      currency: "USD",
      rating: 4.5,
      reviewCount: 0,
      inStock: true,
      badge: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (product) {
      reset({
        sku: product.sku,
        name: product.name,
        description: product.description ?? "",
        category: product.category,
        price: product.price,
        currency: product.currency || "USD",
        rating: product.rating ?? 4.5,
        reviewCount: product.reviewCount ?? 0,
        inStock: product.inStock,
        badge: product.badge ?? "",
      });
    } else {
      reset({
        sku: "",
        name: "",
        description: "",
        category: "Electronics",
        price: 0,
        currency: "USD",
        rating: 4.5,
        reviewCount: 0,
        inStock: true,
        badge: "",
      });
    }
  }, [open, product, reset]);

  if (!open) return null;

  const onSubmit = async (values: ProductFormValues) => {
    try {
      if (isEdit && product) {
        await updateMutation.mutateAsync({
          id: product.id,
          data: {
            name: values.name,
            description: values.description || "",
            category: values.category,
            price: values.price,
            currency: values.currency,
            rating: values.rating,
            reviewCount: values.reviewCount,
            inStock: values.inStock,
            badge: values.badge || undefined,
          },
        });
      } else {
        await createMutation.mutateAsync({
          sku: values.sku,
          name: values.name,
          description: values.description || "",
          category: values.category,
          price: values.price,
          currency: values.currency,
          rating: values.rating,
          reviewCount: values.reviewCount,
          inStock: values.inStock,
          badge: values.badge || undefined,
        });
      }
      onClose();
    } catch (error) {
      if (!applyServerValidationErrors(error, setError)) {
        toast.error(getUserFriendlyErrorMessage(error));
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-lg">
        <div className="mb-4 flex items-center justify-between">
          <h3
            id="product-dialog-title"
            className="text-lg font-semibold text-foreground"
          >
            {isEdit ? "Edit Product" : "New Product"}
          </h3>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X className="size-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sku">SKU</Label>
              <Input
                id="sku"
                disabled={isEdit || isPending}
                placeholder="EL-4K-MON"
                {...register("sku")}
              />
              {errors.sku ? (
                <p className="text-xs text-destructive">{errors.sku.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="category">Category</Label>
              <select
                id="category"
                disabled={isPending}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                {...register("category")}
              >
                <option value="Electronics">Electronics</option>
                <option value="Workspace">Workspace</option>
                <option value="Audio">Audio</option>
                <option value="Accessories">Accessories</option>
              </select>
              {errors.category ? (
                <p className="text-xs text-destructive">
                  {errors.category.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="name">Product Name</Label>
            <Input
              id="name"
              disabled={isPending}
              placeholder='UltraSharp 27" 4K Display'
              {...register("name")}
            />
            {errors.name ? (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Input
              id="description"
              disabled={isPending}
              placeholder="Short product summary..."
              {...register("description")}
            />
            {errors.description ? (
              <p className="text-xs text-destructive">
                {errors.description.message}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="price">Price</Label>
              <Input
                id="price"
                type="number"
                step="0.01"
                disabled={isPending}
                {...register("price")}
              />
              {errors.price ? (
                <p className="text-xs text-destructive">
                  {errors.price.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rating">Rating (0-5)</Label>
              <Input
                id="rating"
                type="number"
                step="0.1"
                disabled={isPending}
                {...register("rating")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="badge">Badge</Label>
              <Input
                id="badge"
                disabled={isPending}
                placeholder="New / Best Seller"
                {...register("badge")}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              disabled={isPending}
              className="size-4 rounded border-input"
              {...register("inStock")}
            />
            <span>In stock</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving..."
                : isEdit
                  ? "Save Changes"
                  : "Create Product"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
