import { I18nManager, type TextStyle, type ViewStyle } from 'react-native'

export function isNativeRTLSwapped(): boolean {
  return Boolean(I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL !== false)
}

export function rtlText(isRTL: boolean): TextStyle | undefined {
  if (!isRTL) return undefined
  if (isNativeRTLSwapped()) {
    return { textAlign: 'left', writingDirection: 'rtl' }
  }
  return { textAlign: 'right', writingDirection: 'rtl' }
}

export function rtlEndText(isRTL = false): TextStyle {
  if (!isRTL) return { textAlign: 'right' }
  return isNativeRTLSwapped() ? { textAlign: 'right' } : { textAlign: 'left' }
}

export function rtlStartAlign(isRTL: boolean): ViewStyle | undefined {
  return isRTL && !isNativeRTLSwapped() ? { alignItems: 'flex-end' } : undefined
}

export const ltrText: TextStyle = { writingDirection: 'ltr' }

export function rtlFlipIcon(isRTL: boolean): ViewStyle | undefined {
  return isRTL ? { transform: [{ rotate: '180deg' }] } : undefined
}
