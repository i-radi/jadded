import React from 'react'
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, type ViewStyle } from 'react-native'
import { colors, fonts, radii } from '@/lib/theme'

export interface ButtonProps {
  label: string
  onPress: () => void
  disabled?: boolean
  loading?: boolean
  tone?: 'primary' | 'danger' | 'plain'
  style?: ViewStyle
  testID?: string
}

export function Button({ label, onPress, disabled, loading, tone = 'primary', style, testID }: ButtonProps) {
  const isDisabled = Boolean(disabled || loading)
  return (
    <TouchableOpacity
      style={[
        s.btn,
        tone === 'danger' && s.danger,
        tone === 'plain' && s.plain,
        isDisabled && s.disabled,
        style,
      ]}
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
    >
      {loading ? (
        <ActivityIndicator color={tone === 'plain' ? colors.text : colors.primaryText} />
      ) : (
        <Text style={[s.txt, tone === 'plain' && s.plainTxt]}>{label}</Text>
      )}
    </TouchableOpacity>
  )
}

const s = StyleSheet.create({
  btn: {
    minHeight: 44,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  danger: { backgroundColor: colors.danger },
  plain: { backgroundColor: colors.mutedSurface },
  disabled: { opacity: 0.45 },
  txt: { color: colors.primaryText, fontFamily: fonts.semibold, fontSize: 14 },
  plainTxt: { color: colors.text },
})
