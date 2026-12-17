import { Headphones, Keyboard, Laptop, Layers, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Product } from "@/features/products/types";

function CategoryVisual({ category }: { category: Product["category"] }) {
  const iconClass = "size-12 text-primary/75";
  switch (category) {
    case "Electronics":
      return <Laptop className={iconClass} />;
    case "Workspace":
      return <Keyboard className={iconClass} />;
    case "Audio":
      return <Headphones className={iconClass} />;
    default:
      return <Layers className={iconClass} />;
  }
}

function formatPrice(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function ProductCard({ product }: { product: Product }) {
  return (
    <Card className="group flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md">
      <div className="relative flex h-44 items-center justify-center border-b border-border bg-muted/50">
        <CategoryVisual category={product.category} />
        <div className="absolute start-3 top-3 flex items-center gap-1.5">
          <Badge variant="secondary">{product.category}</Badge>
          {product.badge ? <Badge>{product.badge}</Badge> : null}
        </div>
        {!product.inStock ? (
          <Badge variant="destructive" className="absolute end-3 top-3">
            Out of stock
          </Badge>
        ) : null}
      </div>

      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base leading-snug">{product.name}</CardTitle>
        </div>
        <p className="font-mono text-xs text-muted-foreground">{product.sku}</p>
      </CardHeader>

      <CardContent className="flex-1 text-start">
        <p className="line-clamp-3 text-sm text-muted-foreground">
          {product.description}
        </p>
      </CardContent>

      <CardFooter className="justify-between border-t border-border pt-4">
        <span className="text-lg font-bold tracking-tight tabular-nums">
          {formatPrice(product.price, product.currency)}
        </span>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Star className="size-3.5 fill-current text-primary" />
          <span className="font-medium text-foreground tabular-nums">
            {product.rating.toFixed(1)}
          </span>
          <span className="tabular-nums">({product.reviewCount})</span>
        </div>
      </CardFooter>
    </Card>
  );
}
