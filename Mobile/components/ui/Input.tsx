import React from 'react'
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts, radii, spacing } from '@/lib/theme'

export interface InputProps extends TextInputProps {
  label?: string
  error?: string | null
}

/**
 * Stacked TextInput enforcing `minHeight: 40` (never `flex: 1` inside vertical column cards)
 * and reserving a fixed error slot so validation messages never cause layout jumps.
 */
export function Input({ label, error, style, ...props }: InputProps) {
  const { isRTL } = useI18n()

  return (
    <View style={s.container}>
      {label ? <Text style={[s.label, rtlText(isRTL)]}>{label}</Text> : null}
      <TextInput
        style={[s.input, error ? s.inputError : null, rtlText(isRTL), style]}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
        {...props}
      />
      <View style={s.errorSlot}>
        {error ? <Text style={[s.errorText, rtlText(isRTL)]}>{error}</Text> : null}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  container: { gap: spacing.xs },
  label: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  input: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  inputError: { borderColor: colors.danger },
  errorSlot: { minHeight: 16, justifyContent: 'center' },
  errorText: { fontFamily: fonts.medium, fontSize: 12, color: colors.danger },
})
