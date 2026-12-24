import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WhatsAppOtpModal } from '@/components/auth/WhatsAppOtpModal'
import { Button } from '@/components/ui/Button'
import { Badge, Card } from '@/components/ui/Primitives'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  deleteMyAccount,
  getMe,
  removeAvatar,
  uploadAvatar,
  type AuthUser,
  type AuthUserProfile,
} from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'

const MAX_AVATAR_BYTES = 5 * 1024 * 1024

export default function AccountScreen() {
  const router = useRouter()
  const { session, loading, signOut, updateUser } = useAuth()
  const { t, lang, setLang, isRTL } = useI18n()
  const { paidPlansEnabled } = usePublicConfig()

  const [profile, setProfile] = useState<AuthUserProfile | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [otpVisible, setOtpVisible] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState<'upload' | 'remove' | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)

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

  const applyAvatarResult = async (updated: AuthUser) => {
    setProfile((prev) => (prev ? { ...prev, avatarUrl: updated.avatarUrl ?? null } : prev))
    await updateUser(updated)
  }

  const mapAvatarError = (
    err: unknown,
    fallbackKey: 'account.avatar.uploadFailed' | 'account.avatar.removeFailed',
  ): string => {
    if (err instanceof ApiRequestError) {
      switch (err.code) {
        case 'FILE_TOO_LARGE':
          return t('account.avatar.fileTooLarge')
        case 'INVALID_FILE_TYPE':
          return t('account.avatar.invalidFileType')
        case 'NETWORK_ERROR':
          return err.message
        default:
          return t(fallbackKey)
      }
    }
    return t(fallbackKey)
  }

  const handleChangeAvatar = async () => {
    if (avatarBusy) return
    setAvatarError(null)
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      setAvatarError(t('account.avatar.permissionDenied'))
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    })
    if (result.canceled || result.assets.length === 0) return
    const asset = result.assets[0]
    if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_AVATAR_BYTES) {
      setAvatarError(t('account.avatar.fileTooLarge'))
      return
    }

    setAvatarBusy('upload')
    try {
      const updated = await uploadAvatar({
        uri: asset.uri,
        name: asset.fileName ?? `avatar-${Date.now()}.jpg`,
        type: asset.mimeType ?? 'image/jpeg',
      })
      await applyAvatarResult(updated)
    } catch (err) {
      setAvatarError(mapAvatarError(err, 'account.avatar.uploadFailed'))
    } finally {
      setAvatarBusy(null)
    }
  }

  const handleRemoveAvatar = async () => {
    if (avatarBusy) return
    setAvatarError(null)
    setAvatarBusy('remove')
    try {
      const updated = await removeAvatar()
      await applyAvatarResult(updated)
    } catch (err) {
      setAvatarError(mapAvatarError(err, 'account.avatar.removeFailed'))
    } finally {
      setAvatarBusy(null)
    }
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
                <View style={s.identityRow}>
                  <UserAvatar
                    name={profile.fullName}
                    avatarUrl={profile.avatarUrl}
                    size={64}
                    accessibilityLabel={t('account.avatar.label')}
                    testID="account-avatar"
                  />
                  <View style={s.identityInfo}>
                    <Text style={[s.name, rtlText(isRTL)]}>{profile.fullName}</Text>
                    <Text style={[s.muted, rtlText(isRTL)]}>{profile.email}</Text>
                    {profile.phoneNumber ? (
                      <Text style={[s.muted, rtlText(isRTL)]}>{profile.phoneNumber}</Text>
                    ) : null}
                  </View>
                </View>
                {avatarError ? (
                  <Text style={[s.error, rtlText(isRTL)]} testID="avatar-error">
                    {avatarError}
                  </Text>
                ) : null}
                <View style={s.avatarActions}>
                  <Button
                    label={t('account.avatar.change')}
                    tone="plain"
                    onPress={() => void handleChangeAvatar()}
                    loading={avatarBusy === 'upload'}
                    disabled={avatarBusy !== null}
                    style={s.avatarBtn}
                    testID="avatar-change-button"
                  />
                  {profile.avatarUrl ? (
                    <Button
                      label={t('account.avatar.remove')}
                      tone="plain"
                      onPress={() => void handleRemoveAvatar()}
                      loading={avatarBusy === 'remove'}
                      disabled={avatarBusy !== null}
                      style={s.avatarBtn}
                      testID="avatar-remove-button"
                    />
                  ) : null}
                </View>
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
                onPress={() => setLang(lang === 'en' ? 'ar' : 'en')}
                testID="account-language-button"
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
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  identityInfo: { flex: 1, gap: spacing.xs },
  avatarActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  avatarBtn: { flex: 1 },
  name: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  dangerTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.danger },
  error: { color: colors.danger, fontSize: 13 },
})
