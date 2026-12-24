import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WhatsAppOtpModal } from '@/components/auth/WhatsAppOtpModal'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { deleteMyAccount, getMe, type AuthUserProfile } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'

export default function AccountScreen() {
  const router = useRouter()
  const { session, loading, signOut } = useAuth()
  const { t, isRTL } = useI18n()

  const [profile, setProfile] = useState<AuthUserProfile | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [otpVisible, setOtpVisible] = useState(false)

  useEffect(() => {
    if (!session) {
      setProfile(null)
      return
    }
    void getMe().then(setProfile).catch(() => {})
  }, [session])

  const handleDelete = async () => {
    setBusy(true)
    setErrorMsg(null)
    try {
      await deleteMyAccount()
      await signOut()
      router.replace('/(auth)/login')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  const handleSignOut = async () => {
    await signOut()
    router.replace('/(auth)/login')
  }

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Text style={[s.title, rtlText(isRTL)]}>{t('account.title')}</Text>

        {!loading && !session ? (
          <>
            <Card style={{ gap: spacing.sm }}>
              <Text style={[s.muted, rtlText(isRTL)]}>{t('account.signedOutDesc')}</Text>
              <Button label={t('auth.signIn')} onPress={() => router.push('/(auth)/login')} />
              <Button label={t('auth.register')} tone="plain" onPress={() => router.push('/(auth)/register')} />
              <Button
                label={t('pricing.title')}
                tone="plain"
                onPress={() => router.push('/subscription/pricing' as Href)}
              />
              <TouchableOpacity onPress={() => router.push('/legal')}>
                <Text style={[s.link, rtlText(isRTL)]}>{t('account.legalTitle')}</Text>
              </TouchableOpacity>
            </Card>
          </>
        ) : null}

        {session ? (
          <>
            {profile ? (
              <Card style={{ gap: spacing.xs }}>
                <Text style={[s.name, rtlText(isRTL)]}>{profile.fullName}</Text>
                <Text style={[s.muted, rtlText(isRTL)]}>{profile.email}</Text>
                {profile.phoneNumber ? (
                  <Text style={[s.muted, rtlText(isRTL)]}>{profile.phoneNumber}</Text>
                ) : null}
                <View style={s.badgeRow}>
                  <Badge
                    label={profile.accountType === 'Merchant' ? t('auth.merchant') : t('auth.individual')}
                    tone="neutral"
                  />
                  {profile.isVerifiedMerchant ? (
                    <Badge label={t('auth.verifiedMerchant')} tone="success" />
                  ) : null}
                  {profile.phoneNumber && profile.isPhoneVerified === true ? (
                    <Badge label={t('phoneOtp.verifiedBadge')} tone="success" />
                  ) : null}
                  {profile.phoneNumber && profile.isPhoneVerified === false ? (
                    <Badge label={t('phoneOtp.unverifiedBadge')} tone="warning" />
                  ) : null}
                </View>
                {profile.phoneNumber && profile.isPhoneVerified === false ? (
                  <Button
                    label={t('phoneOtp.verifyAction')}
                    tone="plain"
                    onPress={() => setOtpVisible(true)}
                    testID="verify-phone-button"
                  />
                ) : null}
              </Card>
            ) : null}

            <Card style={{ gap: spacing.sm }}>
              <Button label={t('listings.sellItem')} onPress={() => router.push('/listings/create')} />
              <Button label={t('listings.myListings')} tone="plain" onPress={() => router.push('/listings/mine')} />
              <Button
                label={t('subscription.title')}
                tone="plain"
                onPress={() => router.push('/subscription' as Href)}
                testID="account-subscription-button"
              />
              <Button
                label={t('pricing.title')}
                tone="plain"
                onPress={() => router.push('/subscription/pricing' as Href)}
                testID="account-pricing-button"
              />
              <TouchableOpacity onPress={() => router.push('/legal')}>
                <Text style={[s.link, rtlText(isRTL)]}>{t('account.legalTitle')}</Text>
              </TouchableOpacity>
              <Button label={t('auth.signOut')} tone="plain" onPress={handleSignOut} />
            </Card>

            <Card style={{ gap: spacing.sm, borderColor: colors.danger }}>
              <Text style={[s.dangerTitle, rtlText(isRTL)]}>{t('account.deleteTitle')}</Text>
              <Text style={[s.muted, rtlText(isRTL)]}>{t('account.deleteDesc')}</Text>
              {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}

              {!confirmDelete ? (
                <Button
                  label={t('account.deleteTitle')}
                  tone="danger"
                  onPress={() => setConfirmDelete(true)}
                />
              ) : (
                <View style={{ gap: spacing.xs }}>
                  <Button
                    label={t('account.deleteConfirm')}
                    tone="danger"
                    onPress={handleDelete}
                    loading={busy}
                    disabled={busy}
                  />
                  <Button
                    label={t('common.cancel')}
                    tone="plain"
                    onPress={() => setConfirmDelete(false)}
                    disabled={busy}
                  />
                </View>
              )}
            </Card>
          </>
        ) : null}
      </ScrollView>

      <WhatsAppOtpModal
        visible={otpVisible}
        onClose={() => setOtpVisible(false)}
        onVerified={() => {
          setOtpVisible(false)
          setProfile((prev) => (prev ? { ...prev, isPhoneVerified: true } : prev))
          void getMe().then(setProfile).catch(() => {})
        }}
        onPhoneMissing={() => {
          setOtpVisible(false)
          router.push('/(auth)/complete-profile')
        }}
      />
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  name: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  dangerTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.danger },
  error: { color: colors.danger, fontSize: 13 },
})
