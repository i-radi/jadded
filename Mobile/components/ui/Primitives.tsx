import React from 'react'
import { StyleSheet, Text, View, type ViewStyle } from 'react-native'
import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'
import { getCurrentLanguage } from '@/lib/i18n/language'
import { captureError } from '@/lib/observability/sentry'
import { colors, fonts, radii, spacing } from '@/lib/theme'

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'danger' | 'warning' }) {
  const bg =
    tone === 'success' ? '#DCFCE7' : tone === 'danger' ? '#FEE2E2' : tone === 'warning' ? '#FEF3C7' : colors.mutedSurface
  const fg =
    tone === 'success' ? '#166534' : tone === 'danger' ? '#991B1B' : tone === 'warning' ? '#92400E' : colors.text
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      <Text style={[s.badgeTxt, { color: fg }]}>{label}</Text>
    </View>
  )
}

export function ErrorMessage({ message }: { message: string | null | undefined }) {
  if (!message) return null
  return (
    <View style={s.errBox}>
      <Text style={s.errTxt}>{message}</Text>
    </View>
  )
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: unknown) {
    captureError(error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={s.fallback}>
          {/* Outside the providers, so the dictionaries are read directly. */}
          <Text style={s.fallbackTxt}>{(getCurrentLanguage() === 'ar' ? ar : en)['common.crash']}</Text>
        </View>
      )
    }
    return this.props.children
  }
}

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeTxt: { fontFamily: fonts.semibold, fontSize: 11.5 },
  errBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: radii.sm,
    padding: spacing.sm,
  },
  errTxt: { color: colors.danger, fontFamily: fonts.medium, fontSize: 12.5 },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  fallbackTxt: { color: colors.text, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center' },
})
