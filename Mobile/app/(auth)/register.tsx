import React, { useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { register as registerAccount } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { isValidEmail } from '@/lib/utils/format'

export default function RegisterScreen() {
  const router = useRouter()
  const { signIn } = useAuth()
  const { t, lang, setLang, isRTL } = useI18n()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const emailError = email.length > 0 && !isValidEmail(email) ? 'Invalid email' : null
  const canSubmit = fullName.trim().length >= 2 && isValidEmail(email) && password.length >= 8 && !busy

  const handleRegister = async () => {
    setBusy(true)
    setErrorMsg(null)
    try {
      const session = await registerAccount({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      })
      await signIn(session)
      router.replace('/(tabs)')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <KeyboardSafeView hasBottomSafeArea>
        <KeyboardSafeScrollView contentContainerStyle={s.scroll}>
          <View style={s.topBar}>
            <TouchableOpacity onPress={() => setLang(lang === 'en' ? 'ar' : 'en')}>
              <Text style={s.langBtn}>{t('auth.switchLang')}</Text>
            </TouchableOpacity>
          </View>

          <Card style={{ gap: spacing.sm }}>
            <Text style={[s.title, rtlText(isRTL)]}>{t('auth.registerTitle')}</Text>
            {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}
            <Input
              label={t('auth.fullName')}
              value={fullName}
              onChangeText={setFullName}
            />
            <Input
              label={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              error={emailError}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Input
              label={t('auth.password')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
            <Button label={t('auth.register')} onPress={handleRegister} disabled={!canSubmit} loading={busy} />
            <TouchableOpacity style={s.linkWrap} onPress={() => router.replace('/(auth)/login')}>
              <Text style={[s.linkTxt, rtlText(isRTL)]}>{t('auth.hasAccount')}</Text>
            </TouchableOpacity>
          </Card>
        </KeyboardSafeScrollView>
      </KeyboardSafeView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end' },
  langBtn: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 14 },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text, marginBottom: spacing.xs },
  error: { color: colors.danger, fontSize: 13 },
  linkWrap: { paddingTop: spacing.xs, alignItems: 'center' },
  linkTxt: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 13 },
})
