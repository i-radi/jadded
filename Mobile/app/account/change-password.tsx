import React, { useState } from 'react'
import { StyleSheet, Text, TouchableOpacity } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AuthGuard } from '@/components/AuthGuard'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { changePassword } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { describeAuthError } from '@/lib/utils/auth-errors'
import { isValidPassword } from '@/lib/utils/password'

export default function ChangePasswordScreen() {
  const router = useRouter()
  const { user, signIn } = useAuth()
  const { t, isRTL } = useI18n()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [notSet, setNotSet] = useState(false)
  const [done, setDone] = useState(false)

  const passwordError =
    newPassword.length > 0 && !isValidPassword(newPassword) ? t('auth.passwordRule') : null
  const canSubmit = currentPassword.length > 0 && isValidPassword(newPassword) && !busy

  const handleSubmit = async () => {
    if (!canSubmit) return
    setBusy(true)
    setErrorMsg(null)
    setDone(false)
    try {
      const next = await changePassword({ currentPassword, newPassword })
      // The server dropped every push token; signing in again re-registers this device.
      await signIn(next)
      setCurrentPassword('')
      setNewPassword('')
      setDone(true)
    } catch (err) {
      setNotSet(err instanceof ApiRequestError && err.code === 'PASSWORD_NOT_SET')
      setErrorMsg(describeAuthError(err, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthGuard>
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <KeyboardSafeView hasBottomSafeArea>
          <KeyboardSafeScrollView contentContainerStyle={s.scroll}>
            <TouchableOpacity onPress={() => router.back()}>
              <Text style={[s.back, rtlText(isRTL)]}>{t('common.back')}</Text>
            </TouchableOpacity>

            <Card style={{ gap: spacing.sm }}>
              <Text style={[s.title, rtlText(isRTL)]}>{t('account.changePassword')}</Text>
              {errorMsg ? (
                <Text style={[s.error, rtlText(isRTL)]} testID="change-password-error">
                  {errorMsg}
                </Text>
              ) : null}
              {done ? (
                <Text style={[s.status, rtlText(isRTL)]} testID="change-password-success">
                  {t('account.passwordChanged')}
                </Text>
              ) : null}
              {notSet ? (
                <Button
                  label={t('account.setPassword')}
                  tone="plain"
                  onPress={() =>
                    router.push({
                      pathname: '/(auth)/forgot-password',
                      params: { email: user?.email ?? '' },
                    })
                  }
                />
              ) : null}

              <Input
                label={t('account.currentPassword')}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                autoCapitalize="none"
                textContentType="password"
                testID="current-password-input"
              />
              <Input
                label={t('auth.newPassword')}
                value={newPassword}
                onChangeText={setNewPassword}
                error={passwordError}
                secureTextEntry
                autoCapitalize="none"
                textContentType="newPassword"
                testID="new-password-input"
              />
              <Text style={[s.muted, rtlText(isRTL)]}>{t('auth.passwordRule')}</Text>
              <Button
                label={t('account.changePassword')}
                onPress={handleSubmit}
                disabled={!canSubmit}
                loading={busy}
                testID="change-password-button"
              />
            </Card>
          </KeyboardSafeScrollView>
        </KeyboardSafeView>
      </SafeAreaView>
    </AuthGuard>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md },
  back: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  error: { color: colors.danger, fontSize: 13 },
  status: { color: colors.primary, fontFamily: fonts.medium, fontSize: 13 },
})
