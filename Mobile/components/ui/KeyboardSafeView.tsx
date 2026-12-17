import React from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, type ScrollViewProps, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

export function KeyboardSafeView({
  children,
  style,
  hasBottomSafeArea = false,
}: {
  children: React.ReactNode
  style?: ViewStyle
  hasBottomSafeArea?: boolean
}) {
  const insets = useSafeAreaInsets()
  return (
    <KeyboardAvoidingView
      style={[{ flex: 1, paddingBottom: hasBottomSafeArea ? insets.bottom : 0 }, style]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {children}
    </KeyboardAvoidingView>
  )
}

export function KeyboardSafeScrollView({ children, ...props }: ScrollViewProps) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" {...props}>
      {children}
    </ScrollView>
  )
}
