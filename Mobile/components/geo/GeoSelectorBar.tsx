import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ComingSoonWaitlistModal } from '@/components/geo/ComingSoonWaitlistModal'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  getGeoCatalog,
  type DistrictCatalogDto,
  type GovernorateCatalogDto,
} from '@/lib/services/geo.service'
import {
  loadSavedGeoLocation,
  saveGeoLocation,
  type GeoRadiusPreset,
  type SavedGeoLocation,
} from '@/lib/storage/geo-location'
import { colors, fonts, radii, spacing } from '@/lib/theme'

const RADIUS_PRESETS: GeoRadiusPreset[] = [0, 10, 25, null]

function findAlexandria(catalog: GovernorateCatalogDto[]): GovernorateCatalogDto | null {
  return (
    catalog.find((g) => g.isActive && g.slug.toLowerCase() === 'alexandria') ??
    catalog.find((g) => g.isActive) ??
    null
  )
}

export interface GeoSelectorBarProps {
  onChange?: (location: SavedGeoLocation) => void
  /**
   * Optional selection owned by the parent (e.g. the feed filter sheet changing the radius).
   * When it differs from the bar's own state the bar adopts it; the parent persists it.
   */
  value?: SavedGeoLocation | null
}

export function GeoSelectorBar({ onChange, value }: GeoSelectorBarProps) {
  const { t, lang, isRTL } = useI18n()

  const [catalog, setCatalog] = useState<GovernorateCatalogDto[]>([])
  const [selected, setSelected] = useState<SavedGeoLocation>({
    governorateId: null,
    districtId: null,
    radiusKm: null,
  })
  const [pickerVisible, setPickerVisible] = useState(false)
  const [waitlistTarget, setWaitlistTarget] = useState<{
    governorate: GovernorateCatalogDto
    district: DistrictCatalogDto | null
  } | null>(null)

  const applySelection = useCallback(
    (next: SavedGeoLocation) => {
      setSelected(next)
      void saveGeoLocation(next)
      onChange?.(next)
    },
    [onChange],
  )

  useEffect(() => {
    let active = true
    void Promise.all([getGeoCatalog().catch(() => null), loadSavedGeoLocation()]).then(
      ([items, saved]) => {
        if (!active) return
        // Without a catalog the saved choice cannot be checked: use it as is and leave storage alone.
        if (!items) {
          const kept: SavedGeoLocation = saved ?? { governorateId: null, districtId: null, radiusKm: null }
          setSelected(kept)
          onChange?.(kept)
          return
        }
        setCatalog(items)

        const alexandria = findAlexandria(items)
        const fallback: SavedGeoLocation = {
          governorateId: alexandria?.id ?? null,
          districtId: null,
          radiusKm: null,
        }

        if (!saved?.governorateId) {
          applySelection(fallback)
          return
        }

        const matchedGov = items.find((g) => g.id === saved.governorateId && g.isActive)
        if (!matchedGov) {
          applySelection(fallback)
          return
        }

        const matchedDistrict = saved.districtId
          ? matchedGov.districts.find((d) => d.id === saved.districtId && d.isActive)
          : null

        if (saved.districtId && !matchedDistrict) {
          applySelection({
            governorateId: matchedGov.id,
            districtId: null,
            radiusKm: saved.radiusKm,
          })
          return
        }

        setSelected(saved)
        onChange?.(saved)
      },
    )
    return () => {
      active = false
    }
  }, [applySelection, onChange])

  useEffect(() => {
    if (!value) return
    setSelected((prev) =>
      prev.governorateId === value.governorateId &&
      prev.districtId === value.districtId &&
      prev.radiusKm === value.radiusKm
        ? prev
        : value,
    )
  }, [value])

  const sortedGovernorates = useMemo(() => {
    return [...catalog].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
    })
  }, [catalog])

  const activeGov = useMemo(
    () => catalog.find((g) => g.id === selected.governorateId) ?? findAlexandria(catalog),
    [catalog, selected.governorateId],
  )

  const activeDistrict = useMemo(
    () => activeGov?.districts.find((d) => d.id === selected.districtId) ?? null,
    [activeGov, selected.districtId],
  )

  const sortedDistricts = useMemo(() => {
    if (!activeGov) return []
    return [...activeGov.districts].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
    })
  }, [activeGov])

  const formatRadius = (radius: GeoRadiusPreset): string => {
    if (radius === null) return t('geo.fullGovernorate')
    if (radius === 0) return t('geo.radiusExact')
    return t('geo.radiusKm', { km: radius })
  }

  const locationSummary = useMemo(() => {
    const govName = activeGov
      ? lang === 'ar'
        ? activeGov.nameAr
        : activeGov.nameEn
      : t('geo.defaultAlexandria')
    const distName = activeDistrict
      ? lang === 'ar'
        ? activeDistrict.nameAr
        : activeDistrict.nameEn
      : null
    const area = distName ? `${govName} · ${distName}` : govName
    // The radius is only applied around a district, so it is not announced without one.
    return selected.districtId ? `${area} (${formatRadius(selected.radiusKm)})` : area
  }, [activeGov, activeDistrict, lang, selected.districtId, selected.radiusKm, t])

  const handleSelectGovernorate = (gov: GovernorateCatalogDto) => {
    if (!gov.isActive) {
      setPickerVisible(false)
      setWaitlistTarget({ governorate: gov, district: null })
      return
    }
    applySelection({
      governorateId: gov.id,
      districtId: null,
      radiusKm: selected.radiusKm,
    })
  }

  const handleSelectDistrict = (gov: GovernorateCatalogDto, dist: DistrictCatalogDto | null) => {
    if (dist && !dist.isActive) {
      setPickerVisible(false)
      setWaitlistTarget({ governorate: gov, district: dist })
      return
    }
    applySelection({
      governorateId: gov.id,
      districtId: dist?.id ?? null,
      radiusKm: selected.radiusKm,
    })
    setPickerVisible(false)
  }

  const handleSelectRadius = (radiusKm: GeoRadiusPreset) => {
    applySelection({
      governorateId: activeGov?.id ?? selected.governorateId,
      districtId: selected.districtId,
      radiusKm,
    })
  }

  const handleBrowseAlexandria = () => {
    const alexandria = findAlexandria(catalog)
    applySelection({
      governorateId: alexandria?.id ?? null,
      districtId: null,
      radiusKm: null,
    })
    setWaitlistTarget(null)
    setPickerVisible(false)
  }

  return (
    <>
      <TouchableOpacity
        style={s.bar}
        onPress={() => setPickerVisible(true)}
        accessibilityRole="button"
        testID="geo-selector-bar"
      >
        <Text style={[s.barLabel, rtlText(isRTL)]} numberOfLines={1}>
          {locationSummary}
        </Text>
      </TouchableOpacity>

      <Modal visible={pickerVisible} animationType="slide" onRequestClose={() => setPickerVisible(false)}>
        <SafeAreaView style={s.modalSafe} edges={['top', 'bottom']}>
          <View style={s.modalHeader}>
            <Text style={[s.modalTitle, rtlText(isRTL)]}>{t('geo.selectLocation')}</Text>
            <TouchableOpacity onPress={() => setPickerVisible(false)}>
              <Text style={s.closeTxt}>{t('common.cancel')}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={s.modalBody}>
            <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('geo.searchRadius')}</Text>
            <View style={s.chipWrap}>
              {RADIUS_PRESETS.map((preset) => {
                const isSelected = selected.radiusKm === preset
                return (
                  <TouchableOpacity
                    key={String(preset)}
                    style={[s.chip, isSelected && s.chipActive]}
                    onPress={() => handleSelectRadius(preset)}
                  >
                    <Text style={[s.chipTxt, isSelected && s.chipTxtActive]}>{formatRadius(preset)}</Text>
                  </TouchableOpacity>
                )
              })}
            </View>

            <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('geo.governorates')}</Text>
            <View style={s.list}>
              {sortedGovernorates.map((gov) => {
                const isSelected = activeGov?.id === gov.id
                const label = lang === 'ar' ? gov.nameAr : gov.nameEn
                return (
                  <TouchableOpacity
                    key={gov.id}
                    style={[s.rowItem, isSelected && s.rowItemActive]}
                    onPress={() => handleSelectGovernorate(gov)}
                    testID={`gov-option-${gov.slug}`}
                  >
                    <Text style={[s.rowTxt, isSelected && s.rowTxtActive, rtlText(isRTL)]}>{label}</Text>
                    {!gov.isActive ? <Badge label={t('geo.comingSoon')} tone="warning" /> : null}
                  </TouchableOpacity>
                )
              })}
            </View>

            {activeGov && sortedDistricts.length > 0 ? (
              <>
                <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('geo.districts')}</Text>
                <View style={s.list}>
                  <TouchableOpacity
                    style={[s.rowItem, selected.districtId === null && s.rowItemActive]}
                    onPress={() => handleSelectDistrict(activeGov, null)}
                  >
                    <Text style={[s.rowTxt, selected.districtId === null && s.rowTxtActive, rtlText(isRTL)]}>
                      {t('geo.allDistricts')}
                    </Text>
                  </TouchableOpacity>
                  {sortedDistricts.map((dist) => {
                    const isSelected = selected.districtId === dist.id
                    const label = lang === 'ar' ? dist.nameAr : dist.nameEn
                    return (
                      <TouchableOpacity
                        key={dist.id}
                        style={[s.rowItem, isSelected && s.rowItemActive]}
                        onPress={() => handleSelectDistrict(activeGov, dist)}
                      >
                        <Text style={[s.rowTxt, isSelected && s.rowTxtActive, rtlText(isRTL)]}>{label}</Text>
                        {!dist.isActive ? <Badge label={t('geo.comingSoon')} tone="warning" /> : null}
                      </TouchableOpacity>
                    )
                  })}
                </View>
              </>
            ) : null}

            <Button label={t('common.confirm')} onPress={() => setPickerVisible(false)} />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <ComingSoonWaitlistModal
        visible={waitlistTarget !== null}
        governorate={waitlistTarget?.governorate ?? null}
        district={waitlistTarget?.district ?? null}
        onClose={() => setWaitlistTarget(null)}
        onBrowseAlexandria={handleBrowseAlexandria}
      />
    </>
  )
}

const s = StyleSheet.create({
  bar: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  barLabel: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.primary },
  modalSafe: { flex: 1, backgroundColor: colors.background },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  modalTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  closeTxt: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  modalBody: { padding: spacing.lg, gap: spacing.md },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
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
  chipTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.text },
  chipTxtActive: { color: colors.primary, fontFamily: fonts.semibold },
  list: { gap: spacing.xs },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  rowItemActive: { borderColor: colors.primary, backgroundColor: '#CCFBF1' },
  rowTxt: { fontFamily: fonts.medium, fontSize: 14, color: colors.text, flex: 1 },
  rowTxtActive: { color: colors.primary, fontFamily: fonts.semibold },
})
