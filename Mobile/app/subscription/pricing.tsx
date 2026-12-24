import React, { useCallback, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useFocusEffect, useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { useLoginRedirect } from '@/hooks/useLoginRedirect'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  getMySubscription,
  getSubscriptionPlans,
  isPlanPurchasable,
  planDisplayName,
  type MySubscription,
  type SubscriptionPlan,
  type SubscriptionPlansResponse,
} from '@/lib/services/subscriptions.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { formatShortDate } from '@/lib/utils/format'
import { formatPriceNumber } from '@/lib/utils/listing-display'
import { describeSubscriptionError } from '@/lib/utils/subscription-errors'

function isPromoLive(promo: SubscriptionPlansResponse['launchPromo'] | undefined): boolean {
  if (!promo?.enabled || !promo.planCode) return false
  if (!promo.endsAt) return true
  const endsAt = new Date(promo.endsAt).getTime()
  return Number.isNaN(endsAt) || endsAt > Date.now()
}

export default function PricingScreen() {
  const router = useRouter()
  const { session } = useAuth()
  const { t, lang, isRTL } = useI18n()
  const goToLogin = useLoginRedirect()
  const signedIn = Boolean(session)

  const [data, setData] = useState<SubscriptionPlansResponse | null>(null)
  const [mine, setMine] = useState<MySubscription | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const [plans, current] = await Promise.all([
        getSubscriptionPlans(),
        signedIn ? getMySubscription().catch(() => null) : Promise.resolve(null),
      ])
      setData(plans)
      setMine(current)
    } catch (err) {
      setErrorMsg(describeSubscriptionError(err, t))
    } finally {
      setLoading(false)
    }
  }, [signedIn, t])

  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const dateLocale = lang === 'ar' ? 'ar-EG' : 'en-US'
  const promoLive = isPromoLive(data?.launchPromo)
  const promoPlanCode = promoLive ? data?.launchPromo.planCode ?? null : null
  const promoPlan = promoPlanCode ? data?.plans.find((p) => p.code === promoPlanCode) ?? null : null
  const currentPlanCode = mine?.plan.code ?? null
  const hasPendingProof = mine?.pending?.manualProofStatus === 'Pending'

  const handleChoose = (plan: SubscriptionPlan) => {
    const target = `/subscription/checkout?planCode=${encodeURIComponent(plan.code)}`
    if (!signedIn) {
      goToLogin(target)
      return
    }
    router.push(target as Href)
  }

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} testID="pricing-back">
          <Text style={s.link}>{t('common.back')}</Text>
        </TouchableOpacity>
        <Text style={[s.title, rtlText(isRTL)]}>{t('pricing.title')}</Text>
      </View>

      <ScrollView
        contentContainerStyle={s.scroll}
        refreshControl={<RefreshControl refreshing={loading && data !== null} onRefresh={load} />}
      >
        <Text style={[s.muted, rtlText(isRTL)]}>{t('pricing.subtitle')}</Text>

        {loading && !data ? <ActivityIndicator color={colors.primary} style={s.spinner} /> : null}

        {errorMsg ? (
          <Card style={s.block}>
            <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text>
            <Button label={t('common.retry')} tone="plain" onPress={() => void load()} />
          </Card>
        ) : null}

        {promoPlan ? (
          <Card style={s.promoCard}>
            <Badge label={t('pricing.promoBadge')} tone="warning" />
            <Text style={[s.promoTxt, rtlText(isRTL)]}>
              {t('pricing.promoDesc', { plan: planDisplayName(promoPlan, lang) })}
            </Text>
            {data?.launchPromo.endsAt ? (
              <Text style={[s.muted, rtlText(isRTL)]}>
                {t('pricing.promoUntil', { date: formatShortDate(data.launchPromo.endsAt, dateLocale) })}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {hasPendingProof ? (
          <Card style={s.noticeCard}>
            <Text style={[s.noticeTxt, rtlText(isRTL)]}>{t('pricing.pendingProofNotice')}</Text>
            <Button
              label={t('subscription.title')}
              tone="plain"
              onPress={() => router.push('/subscription' as Href)}
            />
          </Card>
        ) : null}

        {(data?.plans ?? []).map((plan) => {
          const isCurrent = currentPlanCode === plan.code
          const isPromo = promoPlanCode === plan.code
          const purchasable = isPlanPurchasable(plan)
          const renewing = isCurrent && mine?.source === 'Subscription'
          return (
            <Card key={plan.id} style={isCurrent ? s.planCardCurrent : s.planCard}>
              <View style={s.planHead}>
                <Text style={[s.planName, rtlText(isRTL)]}>{planDisplayName(plan, lang)}</Text>
                <View style={s.badgeRow}>
                  {isCurrent ? <Badge label={t('pricing.currentPlan')} tone="success" /> : null}
                  {isPromo ? <Badge label={t('pricing.promoBadge')} tone="warning" /> : null}
                </View>
              </View>

              <Text style={[s.price, rtlText(isRTL)]}>
                {plan.monthlyPriceEgp > 0
                  ? t('pricing.pricePerMonth', { price: formatPriceNumber(plan.monthlyPriceEgp) })
                  : t('pricing.free')}
              </Text>

              <Text style={[s.feature, rtlText(isRTL)]}>
                {plan.maxActiveListings === null
                  ? t('pricing.listingsUnlimited')
                  : t('pricing.listingsLimit', { count: plan.maxActiveListings })}
              </Text>
              <Text style={[s.feature, rtlText(isRTL)]}>
                {t('pricing.duration', { days: plan.listingDurationDays })}
              </Text>
              <Text style={[s.feature, rtlText(isRTL)]}>
                {plan.featuredBoostsPerMonth > 0
                  ? t('pricing.boosts', { count: plan.featuredBoostsPerMonth })
                  : t('pricing.noBoosts')}
              </Text>
              {plan.code !== 'starter' ? (
                <Text style={[s.feature, rtlText(isRTL)]}>{t('pricing.analyticsIncluded')}</Text>
              ) : null}

              {purchasable ? (
                <Button
                  label={
                    renewing
                      ? t('pricing.renew')
                      : signedIn
                        ? t('pricing.choose')
                        : t('pricing.signInToChoose')
                  }
                  tone={isCurrent ? 'plain' : 'primary'}
                  onPress={() => handleChoose(plan)}
                  testID={`choose-plan-${plan.code}`}
                />
              ) : null}
            </Card>
          )
        })}

        {!loading && data && data.plans.length === 0 ? (
          <Text style={[s.muted, rtlText(isRTL)]}>{t('common.noResults')}</Text>
        ) : null}

        {signedIn ? (
          <Button
            label={t('subscription.title')}
            tone="plain"
            onPress={() => router.push('/subscription' as Href)}
            testID="pricing-my-subscription"
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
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
  promoCard: { gap: spacing.xs, backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  promoTxt: { fontFamily: fonts.semibold, fontSize: 14, color: '#92400E' },
  noticeCard: { gap: spacing.sm, backgroundColor: '#FEF3C7', borderColor: '#FDE68A' },
  noticeTxt: { fontFamily: fonts.medium, fontSize: 13, color: '#92400E' },
  planCard: { gap: spacing.xs },
  planCardCurrent: { gap: spacing.xs, borderColor: colors.primary, borderWidth: 2 },
  planHead: { gap: spacing.xs },
  planName: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  price: { fontFamily: fonts.display, fontSize: 16, color: colors.primary, marginBottom: spacing.xs },
  feature: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.text, borderRadius: radii.sm },
})
