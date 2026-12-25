import React, { useCallback, useEffect, useState } from 'react'
import { Alert, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Image } from 'expo-image'
import { useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AuthGuard } from '@/components/AuthGuard'
import { ListingReasonNotice } from '@/components/listings/ListingReasonNotice'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  deleteListing,
  getSellerQuota,
  listMyListings,
  markListingSold,
  reactivateListing,
  renewListing,
  resolveListingMediaUrl,
  type ListingStatus,
  type SellerListingSummary,
  type SellerQuotaStatus,
} from '@/lib/services/listings.service'
import {
  boostListing,
  getMySubscription,
  type MySubscription,
} from '@/lib/services/subscriptions.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { formatShortDate } from '@/lib/utils/format'
import { isPastExpiry, sellerDisplayStatus } from '@/lib/utils/listing-display'
import { describeSubscriptionError, errorCodeOf } from '@/lib/utils/subscription-errors'

const STATUS_FILTERS: Array<ListingStatus | 'All'> = [
  'All',
  'PendingReview',
  'Approved',
  'NeedsRevision',
  'Sold',
  'Expired',
  'Rejected',
  'SuspendedByReports',
]

function statusTone(status: ListingStatus): 'neutral' | 'success' | 'danger' | 'warning' {
  switch (status) {
    case 'Approved':
      return 'success'
    case 'NeedsRevision':
    case 'PendingReview':
      return 'warning'
    case 'Rejected':
    case 'SuspendedByReports':
      return 'danger'
    default:
      return 'neutral'
  }
}

export default function MyListingsScreen() {
  const router = useRouter()
  const { t, lang, isRTL } = useI18n()
  const { paidPlansEnabled } = usePublicConfig()
  const dateLocale = lang === 'ar' ? 'ar-EG' : 'en-US'

  const [subscription, setSubscription] = useState<MySubscription | null>(null)
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<ListingStatus | 'All'>('All')
  const [quota, setQuota] = useState<SellerQuotaStatus | null>(null)
  const [items, setItems] = useState<SellerListingSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const [q, sub, page] = await Promise.all([
        getSellerQuota().catch(() => null),
        // Boost balance and which listings are already featured; optional for this screen.
        paidPlansEnabled ? getMySubscription().catch(() => null) : Promise.resolve(null),
        listMyListings({
          page: 1,
          pageSize: 50,
          ...(statusFilter !== 'All' ? { status: statusFilter } : {}),
        }),
      ])
      setQuota(q)
      setSubscription(sub)
      setItems(page.items)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'))
    } finally {
      setLoading(false)
    }
  }, [statusFilter, t, paidPlansEnabled])

  useEffect(() => {
    void loadData()
  }, [loadData])

  /** API messages are English only, so known codes are translated here. */
  const actionErrorText = (err: unknown): string => {
    switch (errorCodeOf(err)) {
      case 'LISTING_NOT_RENEWABLE':
        return t('listings.mine.errNotRenewable')
      case 'LISTING_NOT_REACTIVATABLE':
        return t('listings.mine.errNotReactivatable')
      case 'LISTING_QUOTA_EXCEEDED':
        return quota?.maxActiveListings
          ? t('listings.create.errQuotaLimit', { max: quota.maxActiveListings })
          : t('listings.create.errQuotaExceeded')
      default:
        return err instanceof Error ? err.message : t('common.errorGeneric')
    }
  }

  /** Reloads list and quota after success and failure alike: a refusal means the card is stale. */
  const runLifecycleAction = async (id: string, action: (id: string) => Promise<void>, success: string) => {
    setBusyId(id)
    setErrorMsg(null)
    setNoticeMsg(null)
    try {
      await action(id)
      await loadData()
      setNoticeMsg(success)
    } catch (err) {
      const message = actionErrorText(err)
      await loadData()
      setErrorMsg(message)
    } finally {
      setBusyId(null)
    }
  }

  const handleMarkSold = (id: string) => {
    Alert.alert(t('listings.mine.markSoldConfirmTitle'), t('listings.mine.markSoldConfirmMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.confirm'),
        onPress: () => {
          void (async () => {
            setBusyId(id)
            setErrorMsg(null)
            try {
              await markListingSold(id)
              await loadData()
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'))
            } finally {
              setBusyId(null)
            }
          })()
        },
      },
    ])
  }

  const goToPricing = () => router.push('/subscription/pricing' as Href)

  const runBoost = async (id: string) => {
    setBusyId(id)
    setErrorMsg(null)
    setNoticeMsg(null)
    try {
      const res = await boostListing(id)
      setNoticeMsg(
        t('boost.success', {
          date: formatShortDate(res.featuredUntil, dateLocale),
          remaining: res.boostsRemaining,
        }),
      )
      await loadData()
    } catch (err) {
      if (errorCodeOf(err) === 'BOOST_NOT_AVAILABLE') {
        Alert.alert(t('boost.unavailableTitle'), t('boost.err.notAvailable'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('boost.viewPlans'), onPress: goToPricing },
        ])
      } else {
        setErrorMsg(describeSubscriptionError(err, t))
      }
    } finally {
      setBusyId(null)
    }
  }

  const handleBoost = (id: string) => {
    const message = subscription
      ? t('boost.confirmMsgRemaining', { remaining: subscription.boostsRemaining })
      : t('boost.confirmMsg')
    Alert.alert(t('boost.confirmTitle'), message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('boost.action'), onPress: () => void runBoost(id) },
    ])
  }

  const handleDelete = (id: string) => {
    Alert.alert(t('listings.mine.deleteConfirmTitle'), t('listings.mine.deleteConfirmMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusyId(id)
            setErrorMsg(null)
            try {
              await deleteListing(id)
              await loadData()
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'))
            } finally {
              setBusyId(null)
            }
          })()
        },
      },
    ])
  }

  return (
    <AuthGuard returnTo="/listings/mine">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={s.link}>{t('common.back')}</Text>
          </TouchableOpacity>
          <Text style={[s.title, rtlText(isRTL)]}>{t('listings.mine.title')}</Text>
          <TouchableOpacity style={s.sellBtn} onPress={() => router.push('/listings/create')}>
            <Text style={s.sellBtnTxt}>{t('listings.sellItem')}</Text>
          </TouchableOpacity>
        </View>

        {quota ? (
          <View style={s.quotaWrap}>
            <Card style={s.quotaCard}>
              <Text style={[s.quotaTxt, rtlText(isRTL)]}>
                {quota.maxActiveListings === null
                  ? t('listings.create.quotaBannerUnlimited', { active: quota.activeListingsCount })
                  : t('listings.create.quotaBanner', {
                      active: quota.activeListingsCount,
                      max: quota.maxActiveListings,
                    })}
              </Text>
              {paidPlansEnabled ? (
                <TouchableOpacity onPress={() => router.push('/subscription' as Href)} testID="mine-subscription-link">
                  <Text style={[s.quotaLink, rtlText(isRTL)]}>{t('subscription.title')}</Text>
                </TouchableOpacity>
              ) : null}
            </Card>
          </View>
        ) : null}

        <View style={s.filterWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
            {STATUS_FILTERS.map((status) => {
              const active = status === statusFilter
              const label =
                status === 'All' ? t('listings.mine.allStatuses') : t(`listings.status.${status}`)
              return (
                <TouchableOpacity
                  key={status}
                  style={[s.chip, active && s.chipActive]}
                  onPress={() => setStatusFilter(status)}
                >
                  <Text style={[s.chipTxt, active && s.chipTxtActive]}>{label}</Text>
                </TouchableOpacity>
              )
            })}
          </ScrollView>
        </View>

        {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}
        {noticeMsg ? <Text style={[s.notice, rtlText(isRTL)]}>{noticeMsg}</Text> : null}

        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={s.list}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
          ListEmptyComponent={
            !loading ? (
              <Card style={s.emptyCard}>
                <Text style={[s.emptyTxt, rtlText(isRTL)]}>{t('listings.mine.empty')}</Text>
                <Button label={t('listings.sellItem')} onPress={() => router.push('/listings/create')} />
              </Card>
            ) : null
          }
          renderItem={({ item }) => {
            const isBusy = busyId === item.id
            const status = sellerDisplayStatus(item.status, item.expiresAt)
            const expired = status === 'Expired' || isPastExpiry(item.expiresAt)
            // Expired listings are not editable (renew first). Resubmittable ones get their own button.
            const canEdit =
              !item.canResubmit &&
              (status === 'PendingReview' || status === 'NeedsRevision' || status === 'Approved')
            const canMarkSold = status === 'Approved'
            const showNote = status === 'NeedsRevision'
            const canDelete = item.status !== 'SuspendedByReports'
            const featured = paidPlansEnabled
              ? (subscription?.listings.find((l) => l.id === item.id && l.isFeatured) ?? null)
              : null
            const canBoost = paidPlansEnabled && status === 'Approved' && !featured

            return (
              <Card style={s.itemCard}>
                <View style={s.topRow}>
                  {item.coverPhotoUrl ? (
                    <Image
                      source={{ uri: resolveListingMediaUrl(item.coverPhotoUrl) }}
                      style={s.cover}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      recyclingKey={item.id}
                    />
                  ) : (
                    <View style={s.cover} />
                  )}
                  <View style={s.info}>
                    <Text style={[s.itemTitle, rtlText(isRTL)]} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={[s.price, rtlText(isRTL)]}>{item.priceEgp} EGP</Text>
                    <View style={s.badgeRow}>
                      <Badge label={t(`listings.status.${status}`)} tone={statusTone(status)} />
                      <Badge label={t(`listings.create.condition.${item.condition}`)} tone="neutral" />
                      {featured ? <Badge label={t('discovery.featured')} tone="warning" /> : null}
                    </View>
                    {item.expiresAt ? (
                      <Text style={[s.expiryTxt, rtlText(isRTL)]}>
                        {t(expired ? 'listings.mine.expiredOn' : 'listings.mine.expiresOn', {
                          date: formatShortDate(item.expiresAt, dateLocale),
                        })}
                      </Text>
                    ) : null}
                    {featured?.featuredUntil ? (
                      <Text style={[s.featuredTxt, rtlText(isRTL)]}>
                        {t('subscription.featuredUntil', {
                          date: formatShortDate(featured.featuredUntil, dateLocale),
                        })}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {showNote && item.moderationNote ? (
                  <View style={s.noteBox}>
                    <Text style={[s.noteTxt, rtlText(isRTL)]}>
                      {t('listings.mine.moderationNote', { note: item.moderationNote })}
                    </Text>
                  </View>
                ) : null}

                <ListingReasonNotice listing={item} testID={`listing-reason-${item.id}`} />

                <View style={s.actionsRow}>
                  {canEdit ? (
                    <TouchableOpacity
                      style={s.actionChip}
                      disabled={isBusy}
                      onPress={() =>
                        router.push({ pathname: '/listings/create', params: { id: item.id } })
                      }
                    >
                      <Text style={s.actionTxt}>{t('listings.mine.edit')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {item.canResubmit ? (
                    <TouchableOpacity
                      style={[s.actionChip, s.primaryChip]}
                      disabled={isBusy}
                      onPress={() =>
                        router.push({ pathname: '/listings/create', params: { id: item.id } })
                      }
                      testID={`edit-resubmit-${item.id}`}
                    >
                      <Text style={s.primaryChipTxt}>{t('listings.mine.resubmit')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {item.canRenew ? (
                    <TouchableOpacity
                      style={[s.actionChip, s.primaryChip]}
                      disabled={isBusy}
                      onPress={() =>
                        void runLifecycleAction(item.id, renewListing, t('listings.mine.renewSuccess'))
                      }
                      testID={`renew-listing-${item.id}`}
                    >
                      <Text style={s.primaryChipTxt}>{t('listings.mine.renew')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {item.canReactivate ? (
                    <TouchableOpacity
                      style={[s.actionChip, s.primaryChip]}
                      disabled={isBusy}
                      onPress={() =>
                        void runLifecycleAction(item.id, reactivateListing, t('listings.mine.reactivateSuccess'))
                      }
                      testID={`reactivate-listing-${item.id}`}
                    >
                      <Text style={s.primaryChipTxt}>{t('listings.mine.reactivate')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {canMarkSold ? (
                    <TouchableOpacity
                      style={[s.actionChip, s.primaryChip]}
                      disabled={isBusy}
                      onPress={() => handleMarkSold(item.id)}
                    >
                      <Text style={s.primaryChipTxt}>{t('listings.mine.markSold')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {canBoost ? (
                    <TouchableOpacity
                      style={[s.actionChip, s.boostChip]}
                      disabled={isBusy}
                      onPress={() => handleBoost(item.id)}
                      testID={`boost-listing-${item.id}`}
                    >
                      <Text style={s.boostChipTxt}>{t('boost.action')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {canDelete ? (
                    <TouchableOpacity
                      style={[s.actionChip, s.dangerChip]}
                      disabled={isBusy}
                      onPress={() => handleDelete(item.id)}
                    >
                      <Text style={s.dangerChipTxt}>{t('listings.mine.delete')}</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </Card>
            )
          }}
        />
      </SafeAreaView>
    </AuthGuard>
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
    gap: spacing.sm,
  },
  title: { fontFamily: fonts.display, fontSize: 20, color: colors.text, flex: 1 },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  sellBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 8,
  },
  sellBtnTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primaryText },
  quotaWrap: { paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
  quotaCard: { backgroundColor: '#CCFBF1', borderColor: '#99F6E4', padding: spacing.md, gap: spacing.xs },
  quotaLink: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary, textDecorationLine: 'underline' },
  notice: { color: colors.success, paddingHorizontal: spacing.lg, fontFamily: fonts.medium, fontSize: 13 },
  expiryTxt: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  featuredTxt: { fontFamily: fonts.medium, fontSize: 12, color: '#92400E' },
  boostChip: { borderColor: colors.accent, backgroundColor: '#FEF3C7' },
  boostChipTxt: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#92400E' },
  quotaTxt: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.primary },
  filterWrap: { marginBottom: spacing.sm },
  filterRow: { paddingHorizontal: spacing.lg, gap: spacing.xs },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: '#CCFBF1' },
  chipTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.text },
  chipTxtActive: { color: colors.primary, fontFamily: fonts.semibold },
  error: { color: colors.danger, paddingHorizontal: spacing.lg, fontSize: 13 },
  list: { padding: spacing.lg, gap: spacing.md },
  emptyCard: { gap: spacing.md, alignItems: 'center', marginTop: spacing.lg },
  emptyTxt: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  itemCard: { gap: spacing.sm },
  topRow: { flexDirection: 'row', gap: spacing.md },
  cover: { width: 76, height: 76, borderRadius: radii.sm, backgroundColor: colors.mutedSurface },
  info: { flex: 1, gap: 4 },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  price: { fontFamily: fonts.display, fontSize: 15, color: colors.primary },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 2 },
  noteBox: {
    backgroundColor: '#FEF3C7',
    borderRadius: radii.sm,
    padding: spacing.sm,
  },
  noteTxt: { fontFamily: fonts.medium, fontSize: 12.5, color: '#92400E' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  actionChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
  },
  actionTxt: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.text },
  primaryChip: { borderColor: colors.primary, backgroundColor: '#CCFBF1' },
  primaryChipTxt: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.primary },
  dangerChip: { borderColor: colors.danger, backgroundColor: '#FEE2E2' },
  dangerChipTxt: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.danger },
})
