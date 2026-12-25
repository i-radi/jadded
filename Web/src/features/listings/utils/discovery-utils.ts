import type { WebTranslationKey } from "@/lib/i18n";
import type {
  CategoryAttributeField,
  CategoryOption,
  ListingCondition,
  PublicListingPhoto,
  SellerAccountType,
} from "@/features/listings/types";
import { formatNumber } from "@/lib/i18n/format";

type Lang = "ar" | "en";

export function getTotalPages(totalCount: number, pageSize: number): number {
  if (!Number.isFinite(totalCount) || !Number.isFinite(pageSize) || pageSize <= 0) {
    return 1;
  }
  return Math.max(1, Math.ceil(totalCount / pageSize));
}

/** Price digits are always Latin so they read the same in AR and EN. */
export function formatPriceEgp(priceEgp: number): string {
  // Grouping and digits are the same in both languages (R56).
  return formatNumber(priceEgp, "en", { maximumFractionDigits: 2 });
}

export function getConditionLabelKey(
  condition: ListingCondition
): WebTranslationKey {
  switch (condition) {
    case "NewSealed":
      return "listings.condNewSealed";
    case "LikeNew":
      return "listings.condLikeNew";
    case "NeedsMaintenance":
      return "listings.condNeedsMaintenance";
    case "UsedGood":
    default:
      return "listings.condUsedGood";
  }
}

export interface SellerBadge {
  labelKey: WebTranslationKey;
  variant: "success" | "info" | "outline";
}

/**
 * Individual -> «فرد — من بيت لبيت»; verified merchant -> «تاجر موثّق»;
 * unverified merchant -> «تاجر».
 */
export function getSellerBadge(
  accountType: SellerAccountType,
  isVerifiedMerchant: boolean
): SellerBadge {
  if (accountType !== "Merchant") {
    return { labelKey: "discover.sellerIndividual", variant: "success" };
  }
  return isVerifiedMerchant
    ? { labelKey: "discover.sellerVerifiedMerchant", variant: "info" }
    : { labelKey: "discover.sellerMerchant", variant: "outline" };
}

/**
 * Distance badge text («~4 كم منك»). Returns `null` when the API sent no
 * distance (no origin district chosen).
 */
export function formatDistanceBadge(
  distanceKm: number | null | undefined,
  t: (key: WebTranslationKey) => string
): string | null {
  if (distanceKm === null || distanceKm === undefined) return null;
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return null;
  if (distanceKm === 0) return t("discover.distanceSameDistrict");
  const km =
    distanceKm < 1 ? distanceKm.toFixed(1) : String(Math.round(distanceKm));
  return t("discover.distanceAway").replace("{km}", km);
}

export function parseCategoryAttributeFields(
  schemaJson?: string | null
): CategoryAttributeField[] {
  if (!schemaJson) return [];
  try {
    const parsed = JSON.parse(schemaJson) as { fields?: unknown };
    if (!Array.isArray(parsed.fields)) return [];
    return parsed.fields.filter(
      (field): field is CategoryAttributeField =>
        typeof field === "object" &&
        field !== null &&
        typeof (field as { key?: unknown }).key === "string"
    );
  } catch {
    return [];
  }
}

export function findCategoryById(
  tree: CategoryOption[] | undefined,
  id: string
): CategoryOption | null {
  for (const node of tree ?? []) {
    if (node.id === id) return node;
    const child = findCategoryById(node.subcategories, id);
    if (child) return child;
  }
  return null;
}

function humanizeKey(key: string): string {
  const spaced = key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export interface ListingAttributeRow {
  key: string;
  label: string;
  value: string;
}

/**
 * Turns the listing's flat `attributesJson` object into display rows, using
 * the category schema for localized labels (falls back to a humanized key).
 * Empty values and malformed JSON are skipped silently.
 */
export function parseListingAttributes(
  attributesJson: string | null | undefined,
  fields: CategoryAttributeField[],
  lang: Lang,
  labels: { yes: string; no: string }
): ListingAttributeRow[] {
  if (!attributesJson) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(attributesJson);
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return [];
  }

  const fieldByKey = new Map(fields.map((field) => [field.key, field]));
  const entries = Object.entries(parsed as Record<string, unknown>);
  const order = (key: string) => {
    const index = fields.findIndex((field) => field.key === key);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };

  const rows: ListingAttributeRow[] = [];
  for (const [key, raw] of entries.sort((a, b) => order(a[0]) - order(b[0]))) {
    let value: string;
    if (typeof raw === "boolean") {
      value = raw ? labels.yes : labels.no;
    } else if (typeof raw === "number") {
      value = String(raw);
    } else if (typeof raw === "string") {
      value = raw.trim();
    } else {
      continue;
    }
    if (!value) continue;

    const field = fieldByKey.get(key);
    const label =
      (lang === "ar" ? field?.labelAr : field?.labelEn) || humanizeKey(key);
    rows.push({ key, label, value });
  }
  return rows;
}

/** Cover first, then by `sortOrder`. */
export function sortListingPhotos<T extends Pick<PublicListingPhoto, "sortOrder" | "isCover">>(
  photos: T[]
): T[] {
  return [...photos].sort((a, b) => {
    if (a.isCover !== b.isCover) return a.isCover ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });
}

/**
 * `/login?redirect=<return path>`; anything that is not a same-site path
 * falls back to the home page so the login page never redirects off-site.
 */
export function buildLoginRedirectUrl(returnPath: string): string {
  const safe =
    returnPath.startsWith("/") && !returnPath.startsWith("//")
      ? returnPath
      : "/";
  return `/login?redirect=${encodeURIComponent(safe)}`;
}

export function buildListingPath(id: string): string {
  return `/listings/${encodeURIComponent(id)}`;
}

export function buildWhatsAppShareUrl(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

/** Only WhatsApp deep links returned by the API are ever opened. */
export function isWhatsAppUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "wa.me" || parsed.hostname === "api.whatsapp.com")
    );
  } catch {
    return false;
  }
}

export function toTelHref(phoneNumber: string): string {
  return `tel:${phoneNumber.replace(/[^\d+]/g, "")}`;
}

/** Absolute URL for OpenGraph images / share links. */
export function toAbsoluteUrl(pathOrUrl: string, origin: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = origin.replace(/\/+$/, "");
  return `${base}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}
