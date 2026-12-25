import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useRouter, type Href } from 'expo-router'
import { MagnifyingGlass, SlidersHorizontal, X } from 'phosphor-react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { GeoSelectorBar } from '@/components/geo/GeoSelectorBar'
import {
  countActiveFilters,
  EMPTY_FEED_FILTERS,
  FeedFilterSheet,
  parsePriceInput,
  type FeedFilters,
} from '@/components/listings/FeedFilterSheet'
import { ListingCard, ListingCardSkeleton } from '@/components/listings/ListingCard'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { useFavoriteToggle } from '@/hooks/useFavoriteToggle'
import { usePagedList } from '@/hooks/usePagedList'
import { subscribeBlockChanged } from '@/lib/blocks-events'
import { subscribeFavoriteChanged } from '@/lib/favorites-events'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  getCategoriesTree,
  listPublicListings,
  type CategoryTreeItem,
  type PublicListingSummary,
} from '@/lib/services/listings.service'
import { loadIndividualsOnlyChoice, saveIndividualsOnlyChoice } from '@/lib/storage/individuals-only'
import { saveGeoLocation, type GeoRadiusPreset, type SavedGeoLocation } from '@/lib/storage/geo-location'
import { colors, fonts, radii, spacing } from '@/lib/theme'

const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 400
const SKELETON_KEYS = ['sk-1', 'sk-2', 'sk-3']

const keyOfListing = (item: PublicListingSummary) => item.id

export default function DiscoveryFeedScreen() {
  const router = useRouter()
  const { t, isRTL } = useI18n()
  const { session, loading: authLoading } = useAuth()
  const signedIn = Boolean(session)

  // `null` until the geo bar has resolved the saved / default (Alexandria) scope.
  const [geo, setGeo] = useState<SavedGeoLocation | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  // `undefined` while reading storage, `null` when the user never chose.
  const [individualsChoice, setIndividualsChoice] = useState<boolean | null | undefined>(undefined)
  const { individualsOnlyDefault, loading: configLoading } = usePublicConfig()
  const individualsOnly = individualsChoice ?? individualsOnlyDefault
  const [filters, setFilters] = useState<FeedFilters>(EMPTY_FEED_FILTERS)
  const [sheetVisible, setSheetVisible] = useState(false)
  const [categories, setCategories] = useState<CategoryTreeItem[]>([])

  useEffect(() => {
    let active = true
    void getCategoriesTree()
      .then((tree) => {
        if (active) setCategories(tree)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    void loadIndividualsOnlyChoice().then((stored) => {
      // A tap made while storage was loading wins.
      if (active) setIndividualsChoice((prev) => (prev === undefined ? stored : prev))
    })
    return () => {
      active = false
    }
  }, [])

  const chooseIndividualsOnly = useCallback((value: boolean) => {
    setIndividualsChoice(value)
    void saveIndividualsOnlyChoice(value)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [searchInput])

  const handleGeoChange = useCallback((location: SavedGeoLocation) => {
    setGeo((prev) =>
      prev &&
      prev.governorateId === location.governorateId &&
      prev.districtId === location.districtId &&
      prev.radiusKm === location.radiusKm
        ? prev
        : location,
    )
  }, [])

  const governorateId = geo?.governorateId ?? null
  const districtId = geo?.districtId ?? null
  const radiusKm: GeoRadiusPreset = geo?.radiusKm ?? null
  const hasDistrict = districtId !== null

  const fetchPage = useCallback(
    (page: number, pageSize: number) =>
      listPublicListings({
        // With no ids the API itself falls back to Alexandria, so browsing is never blocked.
        governorateId,
        districtId,
        radiusKm,
        categoryId: filters.subcategoryId ?? filters.parentCategoryId,
        condition: filters.condition,
        minPrice: parsePriceInput(filters.minPrice),
        maxPrice: parsePriceInput(filters.maxPrice),
        individualsOnly,
        search,
        sort: filters.sort,
        hasVideo: filters.hasVideo,
        page,
        pageSize,
      }),
    // `signedIn` is listed so `isFavorite` is refreshed after signing in or out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [governorateId, districtId, radiusKm, filters, individualsOnly, search, signedIn],
  )

  const { items, setItems, settled, loading, refreshing, loadingMore, hasMore, error, refresh, reload, loadMore } =
    usePagedList<PublicListingSummary>({
      fetchPage,
      keyOf: keyOfListing,
      pageSize: PAGE_SIZE,
      // Without a stored choice the server default decides, so wait for it instead of loading twice.
      enabled:
        geo !== null && !authLoading && individualsChoice !== undefined && (individualsChoice !== null || !configLoading),
    })

  useEffect(
    () =>
      subscribeFavoriteChanged((listingId, isFavorite) => {
        setItems((prev) => prev.map((item) => (item.id === listingId ? { ...item, isFavorite } : item)))
      }),
    [setItems],
  )

  // A block or unblock changes which sellers the server returns.
  useEffect(
    () =>
      subscribeBlockChanged(() => {
        if (settled) void refresh()
      }),
    [refresh, settled],
  )

  const { toggleFavorite, busyIds } = useFavoriteToggle('/(tabs)')

  const openListing = useCallback(
    (item: PublicListingSummary) => {
      router.push({ pathname: '/listings/[id]', params: { id: item.id } } as Href)
    },
    [router],
  )

  const handleToggleFavorite = useCallback(
    (item: PublicListingSummary) => {
      void toggleFavorite(item.id, item.isFavorite)
    },
    [toggleFavorite],
  )

  const handleApplyFilters = (next: FeedFilters, nextRadius: GeoRadiusPreset) => {
    setFilters(next)
    if (geo && nextRadius !== geo.radiusKm) {
      const nextGeo: SavedGeoLocation = { ...geo, radiusKm: nextRadius }
      setGeo(nextGeo)
      void saveGeoLocation(nextGeo)
    }
    setSheetVisible(false)
  }

  const activeFilterCount = useMemo(
    () => countActiveFilters(filters, radiusKm, hasDistrict),
    [filters, radiusKm, hasDistrict],
  )
  const hasAnyNarrowing = activeFilterCount > 0 || individualsOnly || search.length > 0

  const clearAll = () => {
    setFilters(EMPTY_FEED_FILTERS)
    if (individualsOnly) chooseIndividualsOnly(false)
    setSearchInput('')
    setSearch('')
    if (geo && geo.radiusKm !== null) {
      const nextGeo: SavedGeoLocation = { ...geo, radiusKm: null }
      setGeo(nextGeo)
      void saveGeoLocation(nextGeo)
    }
  }

  const showSkeleton = (!settled || loading) && items.length === 0

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <Text style={[s.brand, rtlText(isRTL)]}>{t('brand.name')}</Text>
        <View style={s.headerActions}>
          <TouchableOpacity onPress={() => router.push('/listings/mine')}>
            <Text style={s.link}>{t('listings.myListings')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.sellBtn} onPress={() => router.push('/listings/create')}>
            <Text style={s.sellBtnTxt}>{t('listings.sellItem')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <GeoSelectorBar onChange={handleGeoChange} value={geo} />

      <View style={s.searchRow}>
        <View style={s.searchBox}>
          <MagnifyingGlass size={18} color={colors.textMuted} />
          <TextInput
            style={[s.searchInput, rtlText(isRTL)]}
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder={t('discovery.searchPlaceholder')}
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            onSubmitEditing={() => setSearch(searchInput.trim())}
            maxLength={100}
            autoCorrect={false}
            testID="feed-search-input"
          />
          {searchInput.length > 0 ? (
            <TouchableOpacity
              onPress={() => setSearchInput('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('discovery.clearSearch')}
            >
              <X size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          style={[s.filterBtn, activeFilterCount > 0 && s.filterBtnActive]}
          onPress={() => setSheetVisible(true)}
          accessibilityRole="button"
          testID="feed-filter-button"
        >
          <SlidersHorizontal size={18} color={activeFilterCount > 0 ? colors.primary : colors.text} />
          <Text style={[s.filterBtnTxt, activeFilterCount > 0 && s.filterBtnTxtActive]}>
            {activeFilterCount > 0
              ? t('discovery.filtersCount', { count: activeFilterCount })
              : t('discovery.filters')}
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[s.individualsPill, individualsOnly && s.individualsPillOn]}
        onPress={() => chooseIndividualsOnly(!individualsOnly)}
        activeOpacity={0.85}
        accessibilityRole="switch"
        accessibilityState={{ checked: individualsOnly }}
        testID="feed-individuals-toggle"
      >
        <Text style={[s.individualsTxt, individualsOnly && s.individualsTxtOn, rtlText(isRTL)]}>
          {t('discovery.individualsOnly')}
        </Text>
        <Switch
          value={individualsOnly}
          onValueChange={chooseIndividualsOnly}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.surface}
        />
      </TouchableOpacity>

      {error && items.length > 0 ? <Text style={[s.inlineError, rtlText(isRTL)]}>{t('discovery.loadError')}</Text> : null}

      {showSkeleton ? (
        <View style={s.list} testID="feed-skeleton">
          {SKELETON_KEYS.map((key) => (
            <ListingCardSkeleton key={key} />
          ))}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={keyOfListing}
          contentContainerStyle={s.list}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing || loading} onRefresh={refresh} tintColor={colors.primary} />
          }
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => (
            <ListingCard
              item={item}
              onPress={openListing}
              onToggleFavorite={handleToggleFavorite}
              favoriteBusy={busyIds.has(item.id)}
            />
          )}
          ListEmptyComponent={
            error ? (
              <Card style={s.stateCard}>
                <Text style={[s.stateTxt, rtlText(isRTL)]}>{t('discovery.loadError')}</Text>
                <Button label={t('common.retry')} onPress={() => void reload()} testID="feed-retry" />
              </Card>
            ) : (
              <Card style={s.stateCard}>
                <Text style={[s.stateTxt, rtlText(isRTL)]} testID="feed-empty">
                  {hasAnyNarrowing ? t('discovery.emptyFiltered') : t('discovery.empty')}
                </Text>
                {hasAnyNarrowing ? (
                  <Button label={t('discovery.clearFilters')} tone="plain" onPress={clearAll} />
                ) : (
                  <Button label={t('listings.sellItem')} onPress={() => router.push('/listings/create')} />
                )}
              </Card>
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={s.footer}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : hasMore ? (
              <View style={s.footer} />
            ) : null
          }
        />
      )}

      <FeedFilterSheet
        visible={sheetVisible}
        categories={categories}
        filters={filters}
        radiusKm={radiusKm}
        hasDistrict={hasDistrict}
        onApply={handleApplyFilters}
        onClose={() => setSheetVisible(false)}
      />
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  brand: { fontFamily: fonts.display, fontSize: 22, fontWeight: '700', color: colors.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sellBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  sellBtnTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primaryText },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 42,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 40,
    paddingVertical: 0,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 42,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  filterBtnActive: { borderColor: colors.primary, backgroundColor: '#CCFBF1' },
  filterBtnTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  filterBtnTxtActive: { color: colors.primary },
  individualsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.accent,
    backgroundColor: '#FFFBEB',
  },
  individualsPillOn: { backgroundColor: '#FEF3C7' },
  individualsTxt: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, fontWeight: '600', color: '#92400E' },
  individualsTxtOn: { fontWeight: '700' },
  inlineError: { color: colors.danger, paddingHorizontal: spacing.lg, fontSize: 12.5, marginBottom: spacing.xs },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  stateCard: { gap: spacing.md, alignItems: 'center', marginTop: spacing.lg },
  stateTxt: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  footer: { alignItems: 'center', paddingVertical: spacing.md, minHeight: 44 },
})
