"use client";

import { Search, Users, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils/cn";
import { useI18n } from "@/hooks/use-i18n";
import {
  FEED_RADIUS_PARAM_VALUES,
  FEED_SEARCH_MAX_LENGTH,
  FEED_SORT_VALUES,
  type FeedSort,
  LISTING_CONDITIONS,
  type FeedFilterState,
  type FeedRadiusParam,
} from "@/features/listings/schemas/feed-search-params";
import { getConditionLabelKey } from "@/features/listings/utils/discovery-utils";
import type {
  CategoryOption,
  ListingCondition,
} from "@/features/listings/types";

const RADIUS_LABEL_KEYS = {
  "0": "discover.radiusSameDistrict",
  "10": "geo.radius10km",
  "25": "geo.radius25km",
  all: "geo.radiusFullGov",
} as const;

const SORT_LABEL_KEYS = {
  nearest: "discover.sortNearest",
  newest: "discover.sortNewest",
  price_asc: "discover.sortPriceAsc",
  price_desc: "discover.sortPriceDesc",
} as const;

export type FeedFilterPatch = Partial<Omit<FeedFilterState, "page">>;

interface FeedFilterBarProps {
  filters: FeedFilterState;
  /** Radius currently applied (URL filter or the geo selector's saved radius). */
  activeRadius: FeedRadiusParam;
  /** Radius is only meaningful once a district is chosen in the geo selector. */
  radiusEnabled: boolean;
  categories: CategoryOption[];
  activeFilterCount: number;
  onChange: (patch: FeedFilterPatch, options?: { debounce?: boolean }) => void;
  onClear: () => void;
}

function parsePriceInput(raw: string): number | null {
  if (raw.trim() === "") return null;
  const value = Math.floor(Number(raw));
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function FeedFilterBar({
  filters,
  activeRadius,
  radiusEnabled,
  categories,
  activeFilterCount,
  onChange,
  onClear,
}: FeedFilterBarProps) {
  const { lang, t } = useI18n();
  const priceRangeInverted =
    filters.minPrice !== null &&
    filters.maxPrice !== null &&
    filters.minPrice > filters.maxPrice;

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4 text-start shadow-xs">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <button
          type="button"
          role="switch"
          aria-checked={filters.individuals}
          onClick={() => onChange({ individuals: !filters.individuals })}
          className={cn(
            "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border-2 px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            filters.individuals
              ? "border-primary bg-primary text-primary-foreground shadow-xs"
              : "border-primary/50 bg-primary/5 text-primary hover:bg-primary/10"
          )}
        >
          <Users className="size-4" aria-hidden="true" />
          <span>{t("discover.individualsOnly")}</span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={filters.hasVideo === true}
          onClick={() => onChange({ hasVideo: filters.hasVideo ? null : true })}
          className={cn(
            "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border-2 px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            filters.hasVideo
              ? "border-primary bg-primary text-primary-foreground shadow-xs"
              : "border-primary/50 bg-primary/5 text-primary hover:bg-primary/10"
          )}
        >
          <Video className="size-4" aria-hidden="true" />
          <span>{t("video.filter")}</span>
        </button>

        <div className="relative w-full">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={filters.q}
            maxLength={FEED_SEARCH_MAX_LENGTH}
            onChange={(event) =>
              onChange({ q: event.target.value }, { debounce: true })
            }
            placeholder={t("discover.searchPlaceholder")}
            aria-label={t("discover.searchLabel")}
            className="h-11 ps-9"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="space-y-1.5">
          <Label htmlFor="feed-sort">{t("discover.sortLabel")}</Label>
          <Select
            id="feed-sort"
            className="h-11"
            value={filters.sort ?? "nearest"}
            onChange={(event) => {
              const value = event.target.value as FeedSort;
              onChange({ sort: value === "nearest" ? null : value });
            }}
          >
            {FEED_SORT_VALUES.map((value) => (
              <option key={value} value={value}>
                {t(SORT_LABEL_KEYS[value])}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="feed-category">{t("discover.categoryLabel")}</Label>
          <Select
            id="feed-category"
            className="h-11"
            value={filters.category ?? ""}
            onChange={(event) =>
              onChange({ category: event.target.value || null })
            }
          >
            <option value="">{t("discover.allCategories")}</option>
            {categories.map((parent) => (
              <optgroup
                key={parent.id}
                label={lang === "ar" ? parent.nameAr : parent.nameEn}
              >
                <option value={parent.id}>
                  {t("discover.allInCategory").replace(
                    "{category}",
                    lang === "ar" ? parent.nameAr : parent.nameEn
                  )}
                </option>
                {(parent.subcategories ?? []).map((child) => (
                  <option key={child.id} value={child.id}>
                    {lang === "ar" ? child.nameAr : child.nameEn}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="feed-condition">{t("discover.conditionLabel")}</Label>
          <Select
            id="feed-condition"
            className="h-11"
            value={filters.condition ?? ""}
            onChange={(event) =>
              onChange({
                condition: (event.target.value || null) as ListingCondition | null,
              })
            }
          >
            <option value="">{t("discover.allConditions")}</option>
            {LISTING_CONDITIONS.map((condition) => (
              <option key={condition} value={condition}>
                {t(getConditionLabelKey(condition))}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="feed-radius">{t("discover.radiusLabel")}</Label>
          <Select
            id="feed-radius"
            className="h-11"
            value={radiusEnabled ? activeRadius : "all"}
            disabled={!radiusEnabled}
            aria-describedby={radiusEnabled ? undefined : "feed-radius-hint"}
            onChange={(event) =>
              onChange({ radius: event.target.value as FeedRadiusParam })
            }
          >
            {FEED_RADIUS_PARAM_VALUES.map((value) => (
              <option key={value} value={value}>
                {t(RADIUS_LABEL_KEYS[value])}
              </option>
            ))}
          </Select>
          {!radiusEnabled ? (
            <p id="feed-radius-hint" className="text-xs text-muted-foreground">
              {t("discover.radiusNeedsDistrict")}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="feed-min-price">{t("discover.minPriceLabel")}</Label>
          <Input
            id="feed-min-price"
            type="number"
            inputMode="numeric"
            min={0}
            step={50}
            dir="ltr"
            value={filters.minPrice ?? ""}
            onChange={(event) =>
              onChange(
                { minPrice: parsePriceInput(event.target.value) },
                { debounce: true }
              )
            }
            placeholder="0"
            className="h-11 text-start"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="feed-max-price">{t("discover.maxPriceLabel")}</Label>
          <Input
            id="feed-max-price"
            type="number"
            inputMode="numeric"
            min={0}
            step={50}
            dir="ltr"
            value={filters.maxPrice ?? ""}
            onChange={(event) =>
              onChange(
                { maxPrice: parsePriceInput(event.target.value) },
                { debounce: true }
              )
            }
            placeholder={t("discover.maxPricePlaceholder")}
            className="h-11 text-start"
          />
        </div>
      </div>

      {priceRangeInverted || activeFilterCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {priceRangeInverted ? t("discover.priceRangeSwapped") : null}
          </p>
          {activeFilterCount > 0 ? (
            <Button variant="ghost" size="sm" onClick={onClear}>
              <X className="size-3.5" aria-hidden="true" />
              {t("discover.clearFilters")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
