import React, { useEffect, useState } from 'react'
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin'
import { useRouter, type Href } from 'expo-router'
import { TermsNotice } from '@/components/legal/TermsNotice'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { loginWithApple, loginWithGoogle, type SocialAuthResponse } from '@/lib/services/social-auth.service'
import { describeApiError } from '@/lib/utils/auth-errors'
import { rememberAppleSignIn } from '@/lib/storage/apple-link'
import { colors, fonts, radii, spacing } from '@/lib/theme'

export function SocialAuthButtons({ returnTo }: { returnTo?: string | null } = {}) {
  const router = useRouter()
  const { signIn } = useAuth()
  const { t, isRTL } = useI18n()
  const { termsVersion } = usePublicConfig()

  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? ''
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() ?? ''

  const [appleAvailable, setAppleAvailable] = useState(false)
  const [busyProvider, setBusyProvider] = useState<'google' | 'apple' | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const googleAvailable = googleWebClientId.length > 0

  useEffect(() => {
    if (googleAvailable) {
      GoogleSignin.configure({
        webClientId: googleWebClientId,
        ...(googleIosClientId ? { iosClientId: googleIosClientId } : {}),
      })
    }
  }, [googleAvailable, googleWebClientId, googleIosClientId])

  useEffect(() => {
    if (Platform.OS !== 'ios') return
    let active = true
    void AppleAuthentication.isAvailableAsync()
      .then((available) => {
        if (active) setAppleAvailable(available)
      })
      .catch(() => {
        if (active) setAppleAvailable(false)
      })
    return () => {
      active = false
    }
  }, [])

  if (!googleAvailable && !appleAvailable) {
    return null
  }

  const mapSocialError = (err: unknown): string => {
    if (err instanceof ApiRequestError) {
      switch (err.code) {
        case 'OAUTH_TOKEN_INVALID':
          return t('auth.oauthTokenInvalid')
        case 'OAUTH_PROVIDER_UNCONFIGURED':
          return t('auth.oauthProviderUnconfigured')
        case 'OAUTH_EMAIL_UNVERIFIED':
          return t('auth.oauthEmailUnverified')
        case 'SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN':
          return t('auth.socialAdminBlocked')
        case 'USER_BANNED':
          return t('auth.userBanned')
        default:
          return describeApiError(err, t)
      }
    }
    return t('common.errorGeneric')
  }

  const completeSocialSignIn = async (session: SocialAuthResponse) => {
    await signIn(session)
    if (session.requiresProfileCompletion || session.user?.requiresProfileCompletion) {
      router.replace(
        (returnTo ? { pathname: '/(auth)/complete-profile', params: { returnTo } } : '/(auth)/complete-profile') as Href,
      )
    } else if (returnTo) {
      router.dismissTo(returnTo as Href)
    } else {
      router.replace('/(tabs)')
    }
  }

  const handleGooglePress = async () => {
    if (busyProvider !== null) return
    setBusyProvider('google')
    setErrorMsg(null)
    try {
      await GoogleSignin.hasPlayServices()
      const response = await GoogleSignin.signIn()
      if (response.type === 'cancelled') return
      const idToken = response.data?.idToken
      if (!idToken) {
        setErrorMsg(t('auth.oauthTokenInvalid'))
        return
      }
      const session = await loginWithGoogle(idToken, termsVersion)
      await completeSocialSignIn(session)
    } catch (err) {
      if (isErrorWithCode(err) && (err.code === statusCodes.SIGN_IN_CANCELLED || err.code === statusCodes.IN_PROGRESS)) {
        return
      }
      setErrorMsg(mapSocialError(err))
    } finally {
      setBusyProvider(null)
    }
  }

  const handleApplePress = async () => {
    if (busyProvider !== null) return
    setBusyProvider('apple')
    setErrorMsg(null)
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      })
      if (!credential.identityToken) {
        setErrorMsg(t('auth.oauthTokenInvalid'))
        return
      }
      const fullName =
        [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ').trim() || null
      const session = await loginWithApple(credential.identityToken, fullName, termsVersion)
      if (session.user?.id) await rememberAppleSignIn(session.user.id)
      await completeSocialSignIn(session)
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? (err as { code?: string }).code : undefined
      if (code === 'ERR_REQUEST_CANCELED') {
        return
      }
      setErrorMsg(mapSocialError(err))
    } finally {
      setBusyProvider(null)
    }
  }

  return (
    <View style={s.container}>
      {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}

      {appleAvailable ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={radii.md}
          style={s.appleBtn}
          onPress={handleApplePress}
        />
      ) : null}

      {googleAvailable ? (
        <TouchableOpacity
          style={[s.googleBtn, busyProvider !== null && s.disabled]}
          onPress={handleGooglePress}
          disabled={busyProvider !== null}
          accessibilityRole="button"
          testID="google-signin-button"
        >
          <Text style={s.googleBtnTxt}>{t('auth.continueWithGoogle')}</Text>
        </TouchableOpacity>
      ) : null}

      <TermsNotice />

      <View style={s.dividerRow}>
        <View style={s.dividerLine} />
        <Text style={s.dividerTxt}>{t('auth.orDivider')}</Text>
        <View style={s.dividerLine} />
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  container: { gap: spacing.sm },
  error: { color: colors.danger, fontSize: 13 },
  appleBtn: { width: '100%', height: 44 },
  googleBtn: {
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  googleBtnTxt: { color: colors.text, fontFamily: fonts.semibold, fontSize: 14 },
  disabled: { opacity: 0.45 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerTxt: { color: colors.textMuted, fontFamily: fonts.medium, fontSize: 12 },
})
