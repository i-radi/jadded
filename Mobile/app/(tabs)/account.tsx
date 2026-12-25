import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AvatarEditor } from '@/components/account/AvatarEditor'
import { DeleteAccountCard } from '@/components/account/DeleteAccountCard'
import { WhatsAppOtpModal } from '@/components/auth/WhatsAppOtpModal'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { useLanguageSwitch } from '@/hooks/useLanguageSwitch'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  getMe,
  type AuthUser,
  type AuthUserProfile,
} from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { isolateLtr } from '@/lib/utils/phone'

export default function AccountScreen() {
  const router = useRouter()
  const { session, loading, signOut, updateUser } = useAuth()
  const { t, isRTL } = useI18n()
  const switchLanguage = useLanguageSwitch()
  const { paidPlansEnabled } = usePublicConfig()

  const [profile, setProfile] = useState<AuthUserProfile | null>(null)
  const [otpVisible, setOtpVisible] = useState(false)

  useEffect(() => {
    if (!session) {
      setProfile(null)
      return
    }
    void getMe().then(setProfile).catch(() => {})
  }, [session])

  const applyAvatarResult = async (updated: AuthUser) => {
    setProfile((prev) => (prev ? { ...prev, avatarUrl: updated.avatarUrl ?? null } : prev))
    await updateUser(updated)
  }

  const hasPassword = profile?.hasPassword ?? session?.user?.hasPassword

  const handlePassword = () => {
    if (hasPassword === false) {
      router.push({
        pathname: '/(auth)/forgot-password',
        params: { email: profile?.email ?? session?.user?.email ?? '' },
      })
    } else {
      router.push('/account/change-password' as Href)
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
              {paidPlansEnabled ? (
                <Button
                  label={t('pricing.title')}
                  tone="plain"
                  onPress={() => router.push('/subscription/pricing' as Href)}
                />
              ) : null}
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
                <AvatarEditor name={profile.fullName} avatarUrl={profile.avatarUrl} onUpdated={applyAvatarResult}>
                  <Text style={[s.name, rtlText(isRTL)]}>{profile.fullName}</Text>
                  <Text style={[s.muted, rtlText(isRTL)]}>{profile.email}</Text>
                  {profile.phoneNumber ? (
                    <Text style={[s.muted, rtlText(isRTL)]}>{isolateLtr(profile.phoneNumber)}</Text>
                  ) : null}
                </AvatarEditor>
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
              <Button
                label={t('profile.editTitle')}
                tone="plain"
                onPress={() => router.push('/account/edit' as Href)}
                testID="account-edit-button"
              />
              <Button
                label={t('block.listTitle')}
                tone="plain"
                onPress={() => router.push('/account/blocked' as Href)}
                testID="account-blocked-button"
              />
              <Button label={t('listings.myListings')} tone="plain" onPress={() => router.push('/listings/mine')} />
              {paidPlansEnabled ? (
                <>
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
                </>
              ) : null}
              <Button
                label={hasPassword === false ? t('account.setPassword') : t('account.changePassword')}
                tone="plain"
                onPress={handlePassword}
                testID="account-password-button"
              />
              <Button
                label={t('auth.switchLang')}
                tone="plain"
                onPress={() => void switchLanguage()}
                testID="account-language-button"
              />
              <TouchableOpacity onPress={() => router.push('/legal')}>
                <Text style={[s.link, rtlText(isRTL)]}>{t('account.legalTitle')}</Text>
              </TouchableOpacity>
              <Button label={t('auth.signOut')} tone="plain" onPress={handleSignOut} />
            </Card>

            <DeleteAccountCard
              userId={profile?.id ?? session.user?.id}
              email={profile?.email ?? session.user?.email}
              hasPassword={hasPassword}
              linkedProviders={profile?.linkedProviders}
              onSetPassword={handlePassword}
              onDeleted={async () => {
                await signOut()
                router.replace('/(auth)/login')
              }}
            />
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
})
