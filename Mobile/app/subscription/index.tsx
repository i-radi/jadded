import React, { useCallback, useState } from 'react'
import { ActivityIndicator, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useFocusEffect, useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AuthGuard } from '@/components/AuthGuard'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { resolveListingMediaUrl } from '@/lib/services/listings.service'
import {
  getMySubscription,
  getSubscriptionPlans,
  planDisplayName,
  type MySubscription,
  type SubscriptionPlan,
} from '@/lib/services/subscriptions.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { formatShortDate } from '@/lib/utils/format'
import { describeSubscriptionError } from '@/lib/utils/subscription-errors'

export default function MySubscriptionScreen() {
  const router = useRouter()
  const { t, lang, isRTL } = useI18n()

  const [data, setData] = useState<MySubscription | null>(null)
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const [mine, plansRes] = await Promise.all([
        getMySubscription(),
        // Only needed to show the name of a pending plan; never blocks the screen.
        getSubscriptionPlans().catch(() => null),
      ])
      setData(mine)
      setPlans(plansRes?.plans ?? [])
    } catch (err) {
      setErrorMsg(describeSubscriptionError(err, t))
    } finally {
      setLoading(false)
    }
  }, [t])

  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const dateLocale = lang === 'ar' ? 'ar-EG' : 'en-US'
  const goToPricing = () => router.push('/subscription/pricing' as Href)
  const goToCheckout = (planCode: string) =>
    router.push(`/subscription/checkout?planCode=${encodeURIComponent(planCode)}` as Href)

  const planNameFor = (code: string): string => {
    const found = plans.find((p) => p.code === code)
    return found ? planDisplayName(found, lang) : code
  }

  const pending = data?.pending ?? null

  return (
    <AuthGuard>
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} testID="subscription-back">
            <Text style={s.link}>{t('common.back')}</Text>
          </TouchableOpacity>
          <Text style={[s.title, rtlText(isRTL)]}>{t('subscription.title')}</Text>
        </View>

        <ScrollView
          contentContainerStyle={s.scroll}
          refreshControl={<RefreshControl refreshing={loading && data !== null} onRefresh={load} />}
        >
          {loading && !data ? <ActivityIndicator color={colors.primary} style={s.spinner} /> : null}

          {errorMsg ? (
            <Card style={s.block}>
              <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text>
              <Button label={t('common.retry')} tone="plain" onPress={() => void load()} />
            </Card>
          ) : null}

          {data ? (
            <>
              <Card style={s.block}>
                <Text style={[s.muted, rtlText(isRTL)]}>{t('subscription.currentPlan')}</Text>
                <Text style={[s.planName, rtlText(isRTL)]} testID="subscription-plan-name">
                  {planDisplayName(data.plan, lang)}
                </Text>
                <View style={s.badgeRow}>
                  <Badge
                    label={t(`subscription.source.${data.source}`)}
                    tone={data.source === 'Subscription' ? 'success' : data.source === 'LaunchPromo' ? 'warning' : 'neutral'}
                  />
                </View>

                {data.startsAt ? (
                  <Text style={[s.row, rtlText(isRTL)]}>
                    {t('subscription.startsAt', { date: formatShortDate(data.startsAt, dateLocale) })}
                  </Text>
                ) : null}
                {data.endsAt ? (
                  <Text style={[s.row, rtlText(isRTL)]}>
                    {t(data.source === 'LaunchPromo' ? 'subscription.promoEndsAt' : 'subscription.endsAt', {
                      date: formatShortDate(data.endsAt, dateLocale),
                    })}
                  </Text>
                ) : null}

                <View style={s.statsRow}>
                  <View style={s.statBox}>
                    <Text style={s.statValue} testID="subscription-slots">
                      {data.maxSlots === null
                        ? t('subscription.slotsUnlimited', { used: data.usedSlots })
                        : t('subscription.slotsUsed', { used: data.usedSlots, max: data.maxSlots })}
                    </Text>
                    <Text style={s.statLabel}>{t('subscription.slotsLabel')}</Text>
                  </View>
                  <View style={s.statBox}>
                    <Text style={s.statValue} testID="subscription-remaining">
                      {data.remainingSlots === null ? t('subscription.unlimited') : String(data.remainingSlots)}
                    </Text>
                    <Text style={s.statLabel}>{t('subscription.remainingLabel')}</Text>
                  </View>
                  <View style={s.statBox}>
                    <Text style={s.statValue} testID="subscription-boosts">
                      {String(data.boostsRemaining)}
                    </Text>
                    <Text style={s.statLabel}>{t('subscription.boostsLabel')}</Text>
                  </View>
                </View>

                <Text style={[s.muted, rtlText(isRTL)]}>
                  {t('pricing.duration', { days: data.plan.listingDurationDays })}
                </Text>

                <Button
                  label={data.source === 'Subscription' ? t('subscription.changePlan') : t('subscription.upgrade')}
                  onPress={goToPricing}
                  testID="subscription-view-plans"
                />
              </Card>

              {pending ? (
                <Card style={pending.manualProofStatus === 'Rejected' ? s.rejectedCard : s.pendingCard}>
                  {pending.manualProofStatus === 'Rejected' ? (
                    <>
                      <Text style={[s.rejectedTitle, rtlText(isRTL)]}>
                        {t('subscription.proofRejected', { plan: planNameFor(pending.planCode) })}
                      </Text>
                      {pending.manualProofNote ? (
                        <Text style={[s.rejectedTxt, rtlText(isRTL)]} testID="subscription-proof-note">
                          {t('subscription.adminNote', { note: pending.manualProofNote })}
                        </Text>
                      ) : null}
                      <Button
                        label={t('subscription.submitAgain')}
                        onPress={() => goToCheckout(pending.planCode)}
                        testID="subscription-submit-again"
                      />
                    </>
                  ) : pending.manualProofStatus === 'Pending' ? (
                    <>
                      <Text style={[s.pendingTitle, rtlText(isRTL)]}>
                        {t('subscription.proofPending', { plan: planNameFor(pending.planCode) })}
                      </Text>
                      <Text style={[s.pendingTxt, rtlText(isRTL)]}>
                        {t('subscription.submittedOn', { date: formatShortDate(pending.createdAt, dateLocale) })}
                      </Text>
                      {pending.manualProofNote ? (
                        <Text style={[s.pendingTxt, rtlText(isRTL)]}>
                          {t('subscription.adminNote', { note: pending.manualProofNote })}
                        </Text>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <Text style={[s.pendingTitle, rtlText(isRTL)]}>
                        {t('subscription.paymentPending', { plan: planNameFor(pending.planCode) })}
                      </Text>
                      <Text style={[s.pendingTxt, rtlText(isRTL)]}>{t('subscription.paymentPendingDesc')}</Text>
                      <Button
                        label={t('subscription.completePayment')}
                        onPress={() => goToCheckout(pending.planCode)}
                        testID="subscription-complete-payment"
                      />
                      <Button label={t('subscription.refresh')} tone="plain" onPress={() => void load()} />
                    </>
                  )}
                </Card>
              ) : null}

              <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('subscription.analyticsTitle')}</Text>

              {!data.analyticsEnabled ? (
                <Card style={s.lockedCard}>
                  <Text style={[s.lockedTitle, rtlText(isRTL)]} testID="subscription-analytics-locked">
                    {t('subscription.analyticsLockedTitle')}
                  </Text>
                  <Text style={[s.muted, rtlText(isRTL)]}>{t('subscription.analyticsLockedDesc')}</Text>
                  <Button label={t('subscription.upgrade')} onPress={goToPricing} testID="subscription-unlock" />
                </Card>
              ) : null}

              {data.listings.length === 0 ? (
                <Text style={[s.muted, rtlText(isRTL)]}>{t('subscription.noListings')}</Text>
              ) : null}

              {data.listings.map((item) => (
                <Card key={item.id} style={s.listingCard}>
                  <View style={s.listingTop}>
                    {item.coverPhotoUrl ? (
                      <Image
                        source={{ uri: resolveListingMediaUrl(item.coverPhotoUrl) }}
                        style={s.cover}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={s.cover} />
                    )}
                    <View style={s.listingInfo}>
                      <Text style={[s.listingTitle, rtlText(isRTL)]} numberOfLines={2}>
                        {item.title}
                      </Text>
                      <View style={s.badgeRow}>
                        <Badge label={t(`listings.status.${item.status}`)} tone="neutral" />
                        {item.isFeatured ? <Badge label={t('discovery.featured')} tone="warning" /> : null}
                      </View>
                      {item.isFeatured && item.featuredUntil ? (
                        <Text style={[s.muted, rtlText(isRTL)]}>
                          {t('subscription.featuredUntil', {
                            date: formatShortDate(item.featuredUntil, dateLocale),
                          })}
                        </Text>
                      ) : null}
                      {item.expiresAt ? (
                        <Text style={[s.muted, rtlText(isRTL)]}>
                          {t('subscription.listingExpiresAt', {
                            date: formatShortDate(item.expiresAt, dateLocale),
                          })}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={s.statsRow}>
                    {(
                      [
                        ['views', item.viewCount],
                        ['phoneClicks', item.phoneClickCount],
                        ['whatsappClicks', item.whatsAppClickCount],
                      ] as const
                    ).map(([key, value]) => (
                      <View key={key} style={s.statBox}>
                        <Text
                          style={[s.statValue, !data.analyticsEnabled && s.statLocked]}
                          testID={`listing-${item.id}-${key}`}
                        >
                          {data.analyticsEnabled ? String(value) : t('subscription.lockedValue')}
                        </Text>
                        <Text style={s.statLabel}>{t(`subscription.metric.${key}`)}</Text>
                      </View>
                    ))}
                  </View>
                </Card>
              ))}
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </AuthGuard>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  title: { fontFamily: fonts.display, fontSize: 20, color: colors.text, flex: 1 },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  scroll: { padding: spacing.lg, paddingTop: 0, gap: spacing.md },
  spinner: { marginTop: spacing.xl },
  block: { gap: spacing.sm },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  error: { color: colors.danger, fontSize: 13 },
  planName: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  row: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.text },
  statsRow: { flexDirection: 'row', gap: spacing.sm },
  statBox: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.mutedSurface,
    borderRadius: radii.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    gap: 2,
  },
  statValue: { fontFamily: fonts.display, fontSize: 16, color: colors.text, textAlign: 'center' },
  statLocked: { color: colors.textMuted },
  statLabel: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textMuted, textAlign: 'center' },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text, marginTop: spacing.xs },
  pendingCard: { gap: spacing.sm, backgroundColor: '#FEF3C7', borderColor: '#FDE68A' },
  pendingTitle: { fontFamily: fonts.semibold, fontSize: 14, color: '#92400E' },
  pendingTxt: { fontFamily: fonts.medium, fontSize: 13, color: '#92400E' },
  rejectedCard: { gap: spacing.sm, backgroundColor: '#FEE2E2', borderColor: colors.danger },
  rejectedTitle: { fontFamily: fonts.semibold, fontSize: 14, color: '#991B1B' },
  rejectedTxt: { fontFamily: fonts.medium, fontSize: 13, color: '#991B1B' },
  lockedCard: { gap: spacing.sm, borderColor: colors.accent },
  lockedTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  listingCard: { gap: spacing.sm },
  listingTop: { flexDirection: 'row', gap: spacing.md },
  cover: { width: 64, height: 64, borderRadius: radii.sm, backgroundColor: colors.mutedSurface },
  listingInfo: { flex: 1, gap: 4 },
  listingTitle: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.text },
})
