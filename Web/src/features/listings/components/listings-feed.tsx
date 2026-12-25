"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { debounce, useQueryStates } from "nuqs";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";
import { useFeedPreferenceStore } from "@/stores/feed-preference-store";
import { useGeoStore } from "@/stores/geo-store";
import {
  FeedFilterBar,
  type FeedFilterPatch,
} from "@/features/listings/components/feed-filter-bar";
import { FeedPagination } from "@/features/listings/components/feed-pagination";
import {
  PublicListingCard,
  PublicListingGridSkeleton,
} from "@/features/listings/components/public-listing-card";
import { useListingsFeed } from "@/features/listings/hooks/use-discovery";
import { useListingCategories } from "@/features/listings/hooks/use-listings";
import {
  buildFeedQuery,
  countActiveFeedFilters,
  feedSearchParams,
  radiusToParam,
  resolveFeedRadius,
  resolveIndividualsOnly,
  type FeedGeoScope,
} from "@/features/listings/schemas/feed-search-params";
import type {
  PagedResult,
  PublicFeedQuery,
  PublicListingSummary,
} from "@/features/listings/types";
import { getTotalPages } from "@/features/listings/utils/discovery-utils";

const FEED_SECTION_ID = "catalog-section";
const URL_DEBOUNCE_MS = 300;
const EMPTY_GEO: FeedGeoScope = {
  governorateId: null,
  districtId: null,
  radiusKm: null,
};

const subscribeNoop = () => () => {};

/** False during SSR/hydration so the persisted geo store never mismatches the server HTML. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
}

export interface InitialFeed {
  /** Scope the server rendered: the default one a first visit asks for. */
  individualsOnly: boolean;
  governorateId?: string;
  data: PagedResult<PublicListingSummary>;
}

interface ListingsFeedProps {
  isAuthenticated: boolean;
  initial?: InitialFeed;
}

const SUBTITLE_KEYS = {
  nearest: "discover.subtitle",
  newest: "discover.subtitleNewest",
  price_asc: "discover.subtitlePriceAsc",
  price_desc: "discover.subtitlePriceDesc",
} as const;

function matchesInitial(query: PublicFeedQuery, initial: InitialFeed) {
  return (
    query.page === 1 &&
    (query.governorateId === undefined ||
      query.governorateId === initial.governorateId) &&
    !query.districtId &&
    !query.categoryId &&
    !query.condition &&
    query.minPrice === undefined &&
    query.maxPrice === undefined &&
    !query.search &&
    !query.sort &&
    !query.hasVideo &&
    Boolean(query.individualsOnly) === initial.individualsOnly
  );
}

/**
 * Public discovery feed (STORY-021/022). Filter state lives in the URL via
 * nuqs; the geo scope comes from the header geo selector (persisted store,
 * API defaults to Alexandria when nothing is chosen yet).
 */
export function ListingsFeed({ isAuthenticated, initial }: ListingsFeedProps) {
  const { lang, t } = useI18n();
  const hydrated = useHydrated();
  const [urlFilters, setFilters] = useQueryStates(feedSearchParams);
  const { config, isLoading: isConfigLoading } = usePublicConfig();
  const storedIndividuals = useFeedPreferenceStore((s) => s.individualsOnly);
  const rememberIndividuals = useFeedPreferenceStore(
    (s) => s.setIndividualsOnly
  );
  const individualsOnly = resolveIndividualsOnly(
    urlFilters.individuals,
    hydrated ? storedIndividuals : null,
    // While the config loads, the server has already told us its default.
    isConfigLoading && initial
      ? initial.individualsOnly
      : config.individualsOnlyDefault
  );
  const filters = { ...urlFilters, individuals: individualsOnly };
  // Don't query before we know whether the server default applies.
  const individualsKnown =
    urlFilters.individuals !== null ||
    storedIndividuals !== null ||
    !isConfigLoading;

  const storeGovernorateId = useGeoStore((s) => s.governorateId);
  const storeDistrictId = useGeoStore((s) => s.districtId);
  const storeRadiusKm = useGeoStore((s) => s.radiusKm);
  const geo: FeedGeoScope = hydrated
    ? {
        governorateId: storeGovernorateId,
        districtId: storeDistrictId,
        radiusKm: storeRadiusKm,
      }
    : EMPTY_GEO;

  // When the buyer changes location in the header selector, go back to page 1;
  // an explicit radius picked there replaces the URL radius filter.
  useEffect(
    () =>
      useGeoStore.subscribe((state, prev) => {
        const radiusChanged = state.radiusKm !== prev.radiusKm;
        const districtChanged = state.districtId !== prev.districtId;
        const governorateChanged = state.governorateId !== prev.governorateId;
        if (!radiusChanged && !districtChanged && !governorateChanged) return;
        // First visit: the selector resolves `null` to the default governorate.
        const isInitialDefault =
          prev.governorateId === null && !radiusChanged && !districtChanged;
        if (isInitialDefault) return;
        void setFilters({
          page: null,
          ...(radiusChanged ? { radius: null } : {}),
        });
      }),
    [setFilters]
  );

  // Text inputs update the URL state instantly; the API query waits for a pause.
  const debouncedSearch = useDebouncedValue(filters.q);
  const debouncedMinPrice = useDebouncedValue(filters.minPrice);
  const debouncedMaxPrice = useDebouncedValue(filters.maxPrice);

  const query = buildFeedQuery(
    {
      ...filters,
      q: debouncedSearch,
      minPrice: debouncedMinPrice,
      maxPrice: debouncedMaxPrice,
    },
    geo
  );

  const { data: categories } = useListingCategories();
  const feed = useListingsFeed(
    query,
    isAuthenticated ? "member" : "guest",
    hydrated && individualsKnown,
    initial && matchesInitial(query, initial) ? initial.data : undefined
  );

  const handleFilterChange = useCallback(
    (patch: FeedFilterPatch, options?: { debounce?: boolean }) => {
      if (typeof patch.individuals === "boolean") {
        rememberIndividuals(patch.individuals);
      }
      void setFilters(
        { ...patch, page: null },
        options?.debounce
          ? { limitUrlUpdates: debounce(URL_DEBOUNCE_MS) }
          : undefined
      );
    },
    [rememberIndividuals, setFilters]
  );

  const handleClear = () => {
    // Clearing an active "individuals only" filter is an explicit "off".
    if (individualsOnly) rememberIndividuals(false);
    void setFilters(null);
  };

  const handlePageChange = (page: number) => {
    void setFilters({ page: page <= 1 ? null : page });
    document
      .getElementById(FEED_SECTION_ID)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const items = feed.data?.items ?? [];
  const totalCount = feed.data?.totalCount ?? 0;
  const totalPages = getTotalPages(
    totalCount,
    feed.data?.pageSize ?? query.pageSize
  );
  const activeFilterCount = countActiveFeedFilters(filters);
  const activeRadius = radiusToParam(resolveFeedRadius(filters.radius, geo));

  return (
    <section
      id={FEED_SECTION_ID}
      aria-label={t("discover.title")}
      className="scroll-mt-20 space-y-5"
    >
      <div className="text-start">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          {t("discover.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t(SUBTITLE_KEYS[filters.sort ?? "nearest"])}
        </p>
      </div>

      <FeedFilterBar
        filters={filters}
        activeRadius={activeRadius}
        radiusEnabled={Boolean(geo.districtId)}
        categories={categories ?? []}
        activeFilterCount={activeFilterCount}
        onChange={handleFilterChange}
        onClear={handleClear}
      />

      {feed.isPending ? (
        <PublicListingGridSkeleton />
      ) : feed.isError ? (
        <ErrorState
          title={t("discover.errorTitle")}
          description={getUserFriendlyErrorMessage(feed.error, lang)}
          onRetry={() => feed.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={t("discover.emptyTitle")}
          description={
            activeFilterCount > 0
              ? t("discover.emptyFilteredDesc")
              : t("discover.emptyDesc")
          }
          action={
            activeFilterCount > 0 ? (
              <Button variant="outline" onClick={handleClear}>
                {t("discover.clearFilters")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="text-start text-xs text-muted-foreground" aria-live="polite">
            {t("discover.resultsCount").replace("{count}", String(totalCount))}
          </p>
          <div
            className={cn(
              "grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
              feed.isPlaceholderData ? "opacity-60" : ""
            )}
            aria-busy={feed.isFetching}
          >
            {items.map((listing) => (
              <PublicListingCard
                key={listing.id}
                listing={listing}
                isAuthenticated={isAuthenticated}
              />
            ))}
          </div>
          <FeedPagination
            page={query.page}
            totalPages={totalPages}
            disabled={feed.isPlaceholderData}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </section>
  );
}
