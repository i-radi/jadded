import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type AppStateStatus,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AuthGuard } from '@/components/AuthGuard'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { ltrText, rtlText } from '@/lib/i18n/rtl-style'
import {
  getPaymentOptions,
  getSubscriptionPlans,
  isPlanPurchasable,
  planDisplayName,
  pollSubscriptionUntilActive,
  startCheckout,
  submitManualProof,
  uploadPaymentProofScreenshot,
  type ManualPaymentMethod,
  type OnlinePaymentProvider,
  type PaymentOptions,
  type PaymentProofScreenshot,
  type SubscriptionPlan,
} from '@/lib/services/subscriptions.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { formatPriceNumber } from '@/lib/utils/listing-display'
import { describeSubscriptionError } from '@/lib/utils/subscription-errors'

const MAX_FILE_BYTES = 5 * 1024 * 1024
const REFERENCE_MAX_LENGTH = 64

type OnlineState =
  | { kind: 'idle' }
  | { kind: 'awaiting'; subscriptionId: string; checkoutUrl: string }
  | { kind: 'checking'; subscriptionId: string; checkoutUrl: string }
  | { kind: 'timeout'; subscriptionId: string; checkoutUrl: string }
  | { kind: 'failed' }
  | { kind: 'active' }

function isWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

export default function SubscriptionCheckoutScreen() {
  const router = useRouter()
  const { t, lang, isRTL } = useI18n()
  const params = useLocalSearchParams<{ planCode?: string }>()
  const planCode = typeof params.planCode === 'string' ? params.planCode.trim() : ''

  const [plan, setPlan] = useState<SubscriptionPlan | null>(null)
  const [options, setOptions] = useState<PaymentOptions | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Online checkout
  const [online, setOnline] = useState<OnlineState>({ kind: 'idle' })
  const [startingProvider, setStartingProvider] = useState<OnlinePaymentProvider | null>(null)
  const [onlineError, setOnlineError] = useState<string | null>(null)

  // Manual transfer
  const [method, setMethod] = useState<ManualPaymentMethod | null>(null)
  const [reference, setReference] = useState('')
  const [screenshot, setScreenshot] = useState<PaymentProofScreenshot | null>(null)
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [manualError, setManualError] = useState<string | null>(null)
  const [manualSubmitted, setManualSubmitted] = useState(false)

  const mountedRef = useRef(true)
  const onlineRef = useRef<OnlineState>(online)
  onlineRef.current = online

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [plansRes, optionsRes] = await Promise.all([getSubscriptionPlans(), getPaymentOptions()])
      const found = plansRes.plans.find((p) => p.code === planCode) ?? null
      if (!found) {
        setLoadError(t('subscription.err.planNotFound'))
      } else if (!isPlanPurchasable(found)) {
        setLoadError(t('subscription.err.planNotPurchasable'))
      }
      setPlan(found)
      setOptions(optionsRes)
      setMethod((prev) => prev ?? optionsRes.manual.methods[0] ?? null)
    } catch (err) {
      setLoadError(describeSubscriptionError(err, t))
    } finally {
      setLoading(false)
    }
  }, [planCode, t])

  useEffect(() => {
    void load()
  }, [load])

  const checkStatus = useCallback(async () => {
    const current = onlineRef.current
    if (current.kind !== 'awaiting' && current.kind !== 'timeout') return
    const { subscriptionId, checkoutUrl } = current
    setOnline({ kind: 'checking', subscriptionId, checkoutUrl })
    setOnlineError(null)
    const outcome = await pollSubscriptionUntilActive(subscriptionId, {
      isCancelled: () => !mountedRef.current,
    })
    if (!mountedRef.current || outcome === 'aborted') return
    if (outcome === 'active') {
      setOnline({ kind: 'active' })
    } else if (outcome === 'failed') {
      setOnline({ kind: 'failed' })
    } else {
      setOnline({ kind: 'timeout', subscriptionId, checkoutUrl })
    }
  }, [])

  // The provider page lives in the system browser: poll as soon as the user comes back.
  useEffect(() => {
    let previous: AppStateStatus = AppState.currentState
    const sub = AppState.addEventListener('change', (next) => {
      const cameBack = previous !== 'active' && next === 'active'
      previous = next
      if (cameBack && onlineRef.current.kind === 'awaiting') {
        void checkStatus()
      }
    })
    return () => sub.remove()
  }, [checkStatus])

  const openCheckoutPage = async (url: string): Promise<boolean> => {
    if (!isWebUrl(url)) return false
    try {
      await Linking.openURL(url)
      return true
    } catch {
      return false
    }
  }

  const handlePayOnline = async (provider: OnlinePaymentProvider) => {
    if (!plan || startingProvider) return
    setStartingProvider(provider)
    setOnlineError(null)
    try {
      const res = await startCheckout(plan.code, provider)
      setOnline({ kind: 'awaiting', subscriptionId: res.subscriptionId, checkoutUrl: res.checkoutUrl })
      const opened = await openCheckoutPage(res.checkoutUrl)
      if (!opened) setOnlineError(t('checkout.errOpenBrowser'))
    } catch (err) {
      setOnlineError(describeSubscriptionError(err, t))
    } finally {
      setStartingProvider(null)
    }
  }

  const handleReopen = async () => {
    const current = onlineRef.current
    if (current.kind !== 'awaiting' && current.kind !== 'timeout') return
    setOnlineError(null)
    setOnline({ kind: 'awaiting', subscriptionId: current.subscriptionId, checkoutUrl: current.checkoutUrl })
    const opened = await openCheckoutPage(current.checkoutUrl)
    if (!opened) setOnlineError(t('checkout.errOpenBrowser'))
  }

  const handlePickScreenshot = async () => {
    if (uploading) return
    setManualError(null)
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      setManualError(t('listings.photos.permissionDenied'))
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      quality: 0.85,
    })
    if (result.canceled || result.assets.length === 0) return
    const asset = result.assets[0]
    if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_FILE_BYTES) {
      setManualError(t('listings.photos.fileTooLarge'))
      return
    }

    setUploading(true)
    try {
      const uploaded = await uploadPaymentProofScreenshot({
        uri: asset.uri,
        name: asset.fileName ?? `payment-proof-${Date.now()}.jpg`,
        type: asset.mimeType ?? 'image/jpeg',
      })
      setScreenshot(uploaded)
      setScreenshotPreview(asset.uri)
    } catch (err) {
      setManualError(describeSubscriptionError(err, t))
    } finally {
      setUploading(false)
    }
  }

  const handleSubmitProof = async () => {
    if (!plan || submitting) return
    const trimmedReference = reference.trim()
    if (!method || !screenshot || trimmedReference.length === 0) {
      setManualError(t('subscription.err.proofRequired'))
      return
    }
    setSubmitting(true)
    setManualError(null)
    try {
      await submitManualProof({
        planCode: plan.code,
        method,
        referenceNumber: trimmedReference,
        screenshotStorageKey: screenshot.storageKey,
        screenshotUrl: screenshot.url,
      })
      setManualSubmitted(true)
    } catch (err) {
      setManualError(describeSubscriptionError(err, t))
    } finally {
      setSubmitting(false)
    }
  }

  const goToSubscription = () => router.replace('/subscription' as Href)

  const manual = options?.manual ?? null
  const slaText = manual ? (lang === 'ar' ? manual.reviewSlaTextAr : manual.reviewSlaTextEn) ?? '' : ''
  const priceText = plan ? formatPriceNumber(plan.monthlyPriceEgp) : ''
  const purchasable = plan !== null && isPlanPurchasable(plan)
  const onlineBusy = online.kind === 'checking' || startingProvider !== null
  const done = online.kind === 'active' || manualSubmitted

  return (
    <AuthGuard>
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <KeyboardSafeView>
          <View style={s.header}>
            <TouchableOpacity onPress={() => router.back()} testID="checkout-back">
              <Text style={s.link}>{t('common.back')}</Text>
            </TouchableOpacity>
            <Text style={[s.title, rtlText(isRTL)]}>{t('checkout.title')}</Text>
          </View>

          <KeyboardSafeScrollView contentContainerStyle={s.scroll}>
            {loading ? <ActivityIndicator color={colors.primary} style={s.spinner} /> : null}

            {loadError ? (
              <Card style={s.block}>
                <Text style={[s.error, rtlText(isRTL)]}>{loadError}</Text>
                <Button label={t('common.retry')} tone="plain" onPress={() => void load()} />
                <Button
                  label={t('pricing.title')}
                  tone="plain"
                  onPress={() => router.replace('/subscription/pricing' as Href)}
                />
              </Card>
            ) : null}

            {plan ? (
              <Card style={s.block}>
                <Text style={[s.muted, rtlText(isRTL)]}>{t('checkout.selectedPlan')}</Text>
                <Text style={[s.planName, rtlText(isRTL)]}>{planDisplayName(plan, lang)}</Text>
                <Text style={[s.price, rtlText(isRTL)]}>{t('pricing.pricePerMonth', { price: priceText })}</Text>
                <Text style={[s.muted, rtlText(isRTL)]}>{t('checkout.cycleNote')}</Text>
              </Card>
            ) : null}

            {online.kind === 'active' ? (
              <Card style={s.successCard}>
                <Text style={[s.successTitle, rtlText(isRTL)]}>{t('checkout.activatedTitle')}</Text>
                <Text style={[s.successTxt, rtlText(isRTL)]}>{t('checkout.activatedDesc')}</Text>
                <Button label={t('subscription.title')} onPress={goToSubscription} testID="checkout-go-subscription" />
              </Card>
            ) : null}

            {manualSubmitted ? (
              <Card style={s.successCard}>
                <Text style={[s.successTitle, rtlText(isRTL)]}>{t('checkout.manual.submittedTitle')}</Text>
                <Text style={[s.successTxt, rtlText(isRTL)]}>
                  {slaText
                    ? t('checkout.manual.submittedDescSla', { sla: slaText })
                    : t('checkout.manual.submittedDesc')}
                </Text>
                <Button label={t('subscription.title')} onPress={goToSubscription} testID="checkout-go-subscription" />
              </Card>
            ) : null}

            {plan && purchasable && options && !done ? (
              <>
                <Card style={s.block}>
                  <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('checkout.online.title')}</Text>

                  {onlineError ? (
                    <Text style={[s.error, rtlText(isRTL)]} testID="checkout-online-error">
                      {onlineError}
                    </Text>
                  ) : null}

                  {online.kind === 'idle' || online.kind === 'failed' ? (
                    <>
                      {online.kind === 'failed' ? (
                        <Text style={[s.error, rtlText(isRTL)]}>{t('checkout.online.failed')}</Text>
                      ) : null}
                      {options.onlineProviders.length > 0 ? (
                        <>
                          <Text style={[s.muted, rtlText(isRTL)]}>{t('checkout.online.desc')}</Text>
                          {options.onlineProviders.map((provider) => (
                            <Button
                              key={provider}
                              label={t('checkout.online.payWith', { provider })}
                              onPress={() => void handlePayOnline(provider)}
                              loading={startingProvider === provider}
                              disabled={onlineBusy || submitting}
                              testID={`pay-online-${provider}`}
                            />
                          ))}
                        </>
                      ) : (
                        <Text style={[s.muted, rtlText(isRTL)]}>{t('checkout.online.unavailable')}</Text>
                      )}
                    </>
                  ) : null}

                  {online.kind === 'awaiting' || online.kind === 'checking' || online.kind === 'timeout' ? (
                    <>
                      <Text style={[s.bodyTxt, rtlText(isRTL)]}>
                        {online.kind === 'checking'
                          ? t('checkout.online.checking')
                          : online.kind === 'timeout'
                            ? t('checkout.online.timeout')
                            : t('checkout.online.awaiting')}
                      </Text>
                      {online.kind === 'checking' ? <ActivityIndicator color={colors.primary} /> : null}
                      <Button
                        label={t('checkout.online.checkStatus')}
                        onPress={() => void checkStatus()}
                        disabled={online.kind === 'checking'}
                        testID="checkout-check-status"
                      />
                      <Button
                        label={t('checkout.online.reopen')}
                        tone="plain"
                        onPress={() => void handleReopen()}
                        disabled={online.kind === 'checking'}
                        testID="checkout-reopen"
                      />
                      {online.kind === 'timeout' ? (
                        <Button label={t('subscription.title')} tone="plain" onPress={goToSubscription} />
                      ) : null}
                    </>
                  ) : null}
                </Card>

                <Card style={s.block}>
                  <Text style={[s.sectionTitle, rtlText(isRTL)]}>{t('checkout.manual.title')}</Text>

                  {manual && manual.methods.length > 0 ? (
                    <>
                      <Text style={[s.muted, rtlText(isRTL)]}>
                        {t('checkout.manual.desc', { amount: priceText })}
                      </Text>

                      <View style={s.chipRow}>
                        {manual.methods.map((item) => {
                          const active = item === method
                          return (
                            <TouchableOpacity
                              key={item}
                              style={[s.chip, active && s.chipActive]}
                              onPress={() => setMethod(item)}
                              testID={`manual-method-${item}`}
                            >
                              <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                                {t(`checkout.manual.method.${item}`)}
                              </Text>
                            </TouchableOpacity>
                          )
                        })}
                      </View>

                      <View style={s.receiverBox}>
                        {method === 'InstaPay' ? (
                          <>
                            <Text style={[s.receiverLabel, rtlText(isRTL)]}>
                              {t('checkout.manual.instaPayAddress')}
                            </Text>
                            <Text style={[s.receiverValue, rtlText(isRTL), ltrText]} selectable>
                              {manual.instaPayAddress ?? ''}
                            </Text>
                            {manual.instaPayBeneficiary ? (
                              <>
                                <Text style={[s.receiverLabel, rtlText(isRTL)]}>
                                  {t('checkout.manual.beneficiary')}
                                </Text>
                                <Text style={[s.receiverValue, rtlText(isRTL)]} selectable>
                                  {manual.instaPayBeneficiary}
                                </Text>
                              </>
                            ) : null}
                          </>
                        ) : null}
                        {method === 'VodafoneCash' ? (
                          <>
                            <Text style={[s.receiverLabel, rtlText(isRTL)]}>
                              {t('checkout.manual.vodafoneNumber')}
                            </Text>
                            <Text style={[s.receiverValue, rtlText(isRTL), ltrText]} selectable>
                              {manual.vodafoneCashNumber ?? ''}
                            </Text>
                          </>
                        ) : null}
                        <Text style={[s.receiverLabel, rtlText(isRTL)]}>{t('checkout.manual.amount')}</Text>
                        <Text style={[s.receiverValue, rtlText(isRTL)]}>
                          {t('discovery.priceEgp', { price: priceText })}
                        </Text>
                      </View>

                      {slaText ? (
                        <Text style={[s.muted, rtlText(isRTL)]}>{t('checkout.manual.sla', { sla: slaText })}</Text>
                      ) : null}

                      {manualError ? (
                        <Text style={[s.error, rtlText(isRTL)]} testID="checkout-manual-error">
                          {manualError}
                        </Text>
                      ) : null}

                      <Text style={[s.fieldLabel, rtlText(isRTL)]}>{t('checkout.manual.screenshot')}</Text>
                      {screenshotPreview ? (
                        <Image source={{ uri: screenshotPreview }} style={s.preview} resizeMode="cover" />
                      ) : null}
                      <Button
                        label={
                          screenshot ? t('checkout.manual.changeScreenshot') : t('checkout.manual.pickScreenshot')
                        }
                        tone="plain"
                        onPress={() => void handlePickScreenshot()}
                        loading={uploading}
                        disabled={uploading || submitting}
                        testID="pick-proof-screenshot"
                      />

                      <Input
                        label={t('checkout.manual.reference')}
                        placeholder={t('checkout.manual.referencePlaceholder')}
                        value={reference}
                        onChangeText={(value) => {
                          setReference(value.slice(0, REFERENCE_MAX_LENGTH))
                          if (manualError) setManualError(null)
                        }}
                        maxLength={REFERENCE_MAX_LENGTH}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        testID="proof-reference-input"
                      />

                      <Button
                        label={t('checkout.manual.submit')}
                        onPress={() => void handleSubmitProof()}
                        loading={submitting}
                        disabled={submitting || uploading || !screenshot || reference.trim().length === 0}
                        testID="submit-proof-button"
                      />
                    </>
                  ) : (
                    <Text style={[s.muted, rtlText(isRTL)]}>{t('checkout.manual.unavailable')}</Text>
                  )}
                </Card>
              </>
            ) : null}
          </KeyboardSafeScrollView>
        </KeyboardSafeView>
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
  bodyTxt: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.text },
  error: { color: colors.danger, fontSize: 13 },
  planName: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  price: { fontFamily: fonts.display, fontSize: 16, color: colors.primary },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  successCard: { gap: spacing.sm, backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
  successTitle: { fontFamily: fonts.display, fontSize: 16, color: '#166534' },
  successTxt: { fontFamily: fonts.medium, fontSize: 13.5, color: '#166534' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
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
  receiverBox: {
    gap: 2,
    backgroundColor: colors.mutedSurface,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  receiverLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
  receiverValue: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  fieldLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  preview: {
    width: 120,
    height: 160,
    borderRadius: radii.sm,
    backgroundColor: colors.mutedSurface,
    alignSelf: 'flex-start',
  },
})
