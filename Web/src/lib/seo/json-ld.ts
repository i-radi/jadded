import { redactPhones } from "@/lib/seo/redact-phones";

export interface ProductJsonLdInput {
  url: string;
  title: string;
  description: string;
  priceEgp: number;
  /** `NewSealed` is the only unused condition. */
  condition: string;
  category: string;
  images: string[];
}

/** `Product` + `Offer`. Deliberately carries no seller and no phone. */
export function buildProductJsonLd(input: ProductJsonLdInput) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: redactPhones(input.title),
    description: redactPhones(input.description),
    category: input.category,
    image: input.images,
    offers: {
      "@type": "Offer",
      url: input.url,
      price: input.priceEgp,
      priceCurrency: "EGP",
      availability: "https://schema.org/InStock",
      itemCondition:
        input.condition === "NewSealed"
          ? "https://schema.org/NewCondition"
          : "https://schema.org/UsedCondition",
    },
  };
}

/** `<` is escaped so that listing text cannot close the script element. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
