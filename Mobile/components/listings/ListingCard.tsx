import React from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Image } from 'expo-image'
import { Heart, MapPin, Star } from 'phosphor-react-native'
import { Badge } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { resolveListingMediaUrl, type PublicListingSummary } from '@/lib/services/listings.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { describeDistance, formatPriceNumber, sellerBadgeKind } from '@/lib/utils/listing-display'

export interface ListingCardProps {
  item: PublicListingSummary
  onPress: (item: PublicListingSummary) => void
  onToggleFavorite: (item: PublicListingSummary) => void
  favoriteBusy?: boolean
}

export function SellerBadge({ accountType, isVerifiedMerchant }: { accountType: string; isVerifiedMerchant: boolean }) {
  const { t } = useI18n()
  const kind = sellerBadgeKind(accountType, isVerifiedMerchant)
  if (kind === 'verifiedMerchant') return <Badge label={t('discovery.seller.verifiedMerchant')} tone="success" />
  if (kind === 'merchant') return <Badge label={t('discovery.seller.merchant')} tone="neutral" />
  return <Badge label={t('discovery.seller.individual')} tone="warning" />
}

export function ListingCard({ item, onPress, onToggleFavorite, favoriteBusy }: ListingCardProps) {
  const { t, lang, isRTL } = useI18n()
  const { paidPlansEnabled } = usePublicConfig()
  const distance = describeDistance(item.distanceKm)
  const districtName = lang === 'ar' ? item.districtNameAr : item.districtNameEn

  return (
    <TouchableOpacity
      style={s.card}
      activeOpacity={0.85}
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      testID={`listing-card-${item.id}`}
    >
      <View style={s.coverWrap}>
        {item.coverPhotoUrl ? (
          <Image source={{ uri: resolveListingMediaUrl(item.coverPhotoUrl) }} style={s.cover}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={item.id}
            transition={150}
          />
        ) : (
          <View style={[s.cover, s.coverEmpty]}>
            <Text style={s.coverEmptyTxt}>{t('discovery.noPhoto')}</Text>
          </View>
        )}

        {paidPlansEnabled && item.isFeatured ? (
          <View style={s.featured}>
            <Star size={12} color="#92400E" weight="fill" />
            <Text style={s.featuredTxt}>{t('discovery.featured')}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={s.heartBtn}
          onPress={() => onToggleFavorite(item)}
          disabled={favoriteBusy}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={item.isFavorite ? t('favorites.remove') : t('favorites.add')}
          accessibilityState={{ selected: item.isFavorite }}
          testID={`listing-fav-${item.id}`}
        >
          <Heart
            size={22}
            color={item.isFavorite ? colors.danger : colors.text}
            weight={item.isFavorite ? 'fill' : 'regular'}
          />
        </TouchableOpacity>
      </View>

      <View style={s.body}>
        <Text style={[s.title, rtlText(isRTL)]} numberOfLines={2}>
          {item.title}
        </Text>

        <View style={s.priceRow}>
          <Text style={s.price}>{t('discovery.priceEgp', { price: formatPriceNumber(item.priceEgp) })}</Text>
          {item.isNegotiable ? <Text style={s.negotiable}>{t('discovery.negotiable')}</Text> : null}
        </View>

        <View style={s.badgeRow}>
          <Badge label={t(`listings.create.condition.${item.condition}`)} tone="neutral" />
          <SellerBadge accountType={item.sellerAccountType} isVerifiedMerchant={item.sellerIsVerifiedMerchant} />
          {item.hasVideo ? <Badge label={t('video.badge')} tone="success" /> : null}
          {item.hasDelivery ? <Badge label={t('discovery.delivery')} tone="neutral" /> : null}
        </View>

        <View style={s.metaRow}>
          <View style={s.districtWrap}>
            <MapPin size={14} color={colors.textMuted} />
            <Text style={[s.district, rtlText(isRTL)]} numberOfLines={1}>
              {districtName}
            </Text>
          </View>
          {distance ? (
            <View style={s.distanceBadge} testID={`listing-distance-${item.id}`}>
              <Text style={s.distanceTxt}>
                {distance.kind === 'same'
                  ? t('discovery.distanceSameDistrict')
                  : t('discovery.distanceAway', { km: distance.km })}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  )
}

/** Static placeholder shown while the first page loads. */
export function ListingCardSkeleton() {
  return (
    <View style={s.card} testID="listing-card-skeleton">
      <View style={[s.cover, s.skeletonBlock]} />
      <View style={s.body}>
        <View style={[s.skeletonLine, { width: '80%' }]} />
        <View style={[s.skeletonLine, { width: '35%' }]} />
        <View style={[s.skeletonLine, { width: '60%' }]} />
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  coverWrap: { position: 'relative' },
  cover: { width: '100%', height: 170, backgroundColor: colors.mutedSurface },
  coverEmpty: { alignItems: 'center', justifyContent: 'center' },
  coverEmptyTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.textMuted },
  featured: {
    position: 'absolute',
    top: spacing.sm,
    start: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  featuredTxt: { fontFamily: fonts.semibold, fontSize: 11.5, color: '#92400E' },
  heartBtn: {
    position: 'absolute',
    top: spacing.sm,
    end: spacing.sm,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  body: { padding: spacing.md, gap: 6 },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  price: { fontFamily: fonts.display, fontSize: 16, fontWeight: '700', color: colors.primary },
  negotiable: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  districtWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  district: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted, flexShrink: 1 },
  distanceBadge: {
    backgroundColor: '#CCFBF1',
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  distanceTxt: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.primary },
  skeletonBlock: { backgroundColor: colors.border },
  skeletonLine: { height: 12, borderRadius: 6, backgroundColor: colors.border },
})
