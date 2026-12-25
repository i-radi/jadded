import React, { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  LISTING_CONDITIONS,
  LISTING_SORTS,
  type CategoryTreeItem,
  type ListingCondition,
  type ListingSort,
} from '@/lib/services/listings.service'
import type { GeoRadiusPreset } from '@/lib/storage/geo-location'
import { colors, fonts, radii, spacing } from '@/lib/theme'

export interface FeedFilters {
  /** Top-level category; sent as `categoryId` when no subcategory is picked (API includes its children). */
  parentCategoryId: string | null
  subcategoryId: string | null
  condition: ListingCondition | null
  minPrice: string
  maxPrice: string
  /** Ordering, not a filter: it does not count as active. */
  sort: ListingSort
  /** Only listings with a working-proof video. */
  hasVideo: boolean
}

export const EMPTY_FEED_FILTERS: FeedFilters = {
  parentCategoryId: null,
  subcategoryId: null,
  condition: null,
  minPrice: '',
  maxPrice: '',
  sort: 'nearest',
  hasVideo: false,
}

/** `null` for an empty box, `NaN` for text that is not a valid non-negative price. */
export function parsePriceInput(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const value = Number(trimmed)
  return Number.isFinite(value) && value >= 0 ? value : Number.NaN
}

export function isPriceRangeValid(filters: Pick<FeedFilters, 'minPrice' | 'maxPrice'>): boolean {
  const min = parsePriceInput(filters.minPrice)
  const max = parsePriceInput(filters.maxPrice)
  if (Number.isNaN(min) || Number.isNaN(max)) return false
  return min === null || max === null || min <= max
}

export function countActiveFilters(filters: FeedFilters, radiusKm: GeoRadiusPreset, hasDistrict: boolean): number {
  let count = 0
  if (filters.parentCategoryId || filters.subcategoryId) count += 1
  if (filters.condition) count += 1
  if (filters.minPrice.trim() || filters.maxPrice.trim()) count += 1
  if (hasDistrict && radiusKm !== null) count += 1
  if (filters.hasVideo) count += 1
  return count
}

const RADIUS_PRESETS: GeoRadiusPreset[] = [0, 10, 25, null]

export interface FeedFilterSheetProps {
  visible: boolean
  categories: CategoryTreeItem[]
  filters: FeedFilters
  radiusKm: GeoRadiusPreset
  /** Distance filtering needs an origin district; without one the radius row is disabled. */
  hasDistrict: boolean
  onApply: (filters: FeedFilters, radiusKm: GeoRadiusPreset) => void
  onClose: () => void
}

export function FeedFilterSheet({
  visible,
  categories,
  filters,
  radiusKm,
  hasDistrict,
  onApply,
  onClose,
}: FeedFilterSheetProps) {
  const { t, lang, isRTL } = useI18n()
  const insets = useSafeAreaInsets()

  const [draft, setDraft] = useState<FeedFilters>(filters)
  const [draftRadius, setDraftRadius] = useState<GeoRadiusPreset>(radiusKm)

  useEffect(() => {
    if (!visible) return
    setDraft(filters)
    setDraftRadius(radiusKm)
  }, [visible, filters, radiusKm])

  const selectedParent = categories.find((c) => c.id === draft.parentCategoryId) ?? null
  const priceValid = isPriceRangeValid(draft)

  const radiusLabel = (preset: GeoRadiusPreset): string => {
    if (preset === null) return t('geo.fullGovernorate')
    if (preset === 0) return t('discovery.filter.radiusSameDistrict')
    return t('geo.radiusKm', { km: preset })
  }

  const handleReset = () => {
    setDraft(EMPTY_FEED_FILTERS)
    setDraftRadius(null)
  }

  const handleApply = () => {
    if (!priceValid) return
    onApply(
      { ...draft, minPrice: draft.minPrice.trim(), maxPrice: draft.maxPrice.trim() },
      hasDistrict ? draftRadius : radiusKm,
    )
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafeView>
        <View style={s.backdrop}>
          <Pressable style={s.dismissArea} onPress={onClose} accessibilityLabel={t('common.cancel')} />
          <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]} testID="feed-filter-sheet">
            <View style={s.grabber} />
            <View style={s.header}>
              <Text style={[s.title, rtlText(isRTL)]}>{t('discovery.filter.title')}</Text>
              <TouchableOpacity onPress={handleReset} testID="filter-reset">
                <Text style={s.resetTxt}>{t('discovery.filter.reset')}</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
              <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('discovery.sort.title')}</Text>
              <View style={s.chipWrap}>
                {LISTING_SORTS.map((sort) => (
                  <Chip
                    key={sort}
                    label={t(`discovery.sort.${sort}`)}
                    active={draft.sort === sort}
                    onPress={() => setDraft((d) => ({ ...d, sort }))}
                    testID={`filter-sort-${sort}`}
                  />
                ))}
              </View>

              <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('listings.create.category')}</Text>
              <View style={s.chipWrap}>
                <Chip
                  label={t('discovery.filter.allCategories')}
                  active={draft.parentCategoryId === null}
                  onPress={() => setDraft((d) => ({ ...d, parentCategoryId: null, subcategoryId: null }))}
                />
                {categories.map((cat) => (
                  <Chip
                    key={cat.id}
                    label={lang === 'ar' ? cat.nameAr : cat.nameEn}
                    active={draft.parentCategoryId === cat.id}
                    onPress={() => setDraft((d) => ({ ...d, parentCategoryId: cat.id, subcategoryId: null }))}
                    testID={`filter-category-${cat.slug}`}
                  />
                ))}
              </View>

              {selectedParent && selectedParent.subcategories.length > 0 ? (
                <>
                  <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('listings.create.subcategory')}</Text>
                  <View style={s.chipWrap}>
                    <Chip
                      label={t('discovery.filter.allSubcategories')}
                      active={draft.subcategoryId === null}
                      onPress={() => setDraft((d) => ({ ...d, subcategoryId: null }))}
                    />
                    {selectedParent.subcategories.map((sub) => (
                      <Chip
                        key={sub.id}
                        label={lang === 'ar' ? sub.nameAr : sub.nameEn}
                        active={draft.subcategoryId === sub.id}
                        onPress={() => setDraft((d) => ({ ...d, subcategoryId: sub.id }))}
                      />
                    ))}
                  </View>
                </>
              ) : null}

              <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('listings.create.conditionTitle')}</Text>
              <View style={s.chipWrap}>
                <Chip
                  label={t('discovery.filter.anyCondition')}
                  active={draft.condition === null}
                  onPress={() => setDraft((d) => ({ ...d, condition: null }))}
                />
                {LISTING_CONDITIONS.map((condition) => (
                  <Chip
                    key={condition}
                    label={t(`listings.create.condition.${condition}`)}
                    active={draft.condition === condition}
                    onPress={() => setDraft((d) => ({ ...d, condition }))}
                    testID={`filter-condition-${condition}`}
                  />
                ))}
              </View>

              <View style={s.chipWrap}>
                <Chip
                  label={t('discovery.filter.hasVideo')}
                  active={draft.hasVideo}
                  onPress={() => setDraft((d) => ({ ...d, hasVideo: !d.hasVideo }))}
                  testID="filter-has-video"
                />
              </View>

              <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('discovery.filter.price')}</Text>
              <View style={s.priceRow}>
                <View style={s.priceCol}>
                  <Input
                    label={t('discovery.filter.minPrice')}
                    value={draft.minPrice}
                    onChangeText={(minPrice) => setDraft((d) => ({ ...d, minPrice }))}
                    keyboardType="numeric"
                    maxLength={9}
                    testID="filter-min-price"
                  />
                </View>
                <View style={s.priceCol}>
                  <Input
                    label={t('discovery.filter.maxPrice')}
                    value={draft.maxPrice}
                    onChangeText={(maxPrice) => setDraft((d) => ({ ...d, maxPrice }))}
                    keyboardType="numeric"
                    maxLength={9}
                    testID="filter-max-price"
                  />
                </View>
              </View>
              {!priceValid ? (
                <Text style={[s.error, rtlText(isRTL)]} testID="filter-price-error">
                  {t('discovery.filter.priceRangeInvalid')}
                </Text>
              ) : null}

              <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('geo.searchRadius')}</Text>
              <View style={s.chipWrap}>
                {RADIUS_PRESETS.map((preset) => (
                  <Chip
                    key={String(preset)}
                    label={radiusLabel(preset)}
                    active={hasDistrict ? draftRadius === preset : preset === null}
                    disabled={!hasDistrict}
                    onPress={() => setDraftRadius(preset)}
                    testID={`filter-radius-${String(preset)}`}
                  />
                ))}
              </View>
              {!hasDistrict ? (
                <Text style={[s.hint, rtlText(isRTL)]}>{t('discovery.filter.radiusNeedsDistrict')}</Text>
              ) : null}
            </ScrollView>

            <View style={s.footer}>
              <Button
                label={t('discovery.filter.apply')}
                onPress={handleApply}
                disabled={!priceValid}
                testID="filter-apply"
              />
            </View>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  )
}

function Chip({
  label,
  active,
  disabled,
  onPress,
  testID,
}: {
  label: string
  active: boolean
  disabled?: boolean
  onPress: () => void
  testID?: string
}) {
  return (
    <TouchableOpacity
      style={[s.chip, active && s.chipActive, disabled && s.chipDisabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled: Boolean(disabled) }}
      testID={testID}
    >
      <Text style={[s.chipTxt, active && s.chipTxtActive]}>{label}</Text>
    </TouchableOpacity>
  )
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  dismissArea: { flex: 1 },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    paddingTop: spacing.sm,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  title: { fontFamily: fonts.display, fontSize: 18, fontWeight: '700', color: colors.text },
  resetTxt: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginTop: spacing.xs },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: '#CCFBF1' },
  chipDisabled: { opacity: 0.45 },
  chipTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.text },
  chipTxtActive: { color: colors.primary, fontFamily: fonts.semibold },
  priceRow: { flexDirection: 'row', gap: spacing.md },
  priceCol: { flex: 1 },
  error: { color: colors.danger, fontSize: 12.5 },
  hint: { color: colors.textMuted, fontSize: 12.5 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
})
