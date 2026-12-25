import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Modal, Platform, StyleSheet, Text, View } from 'react-native'
import { Button } from '@/components/ui/Button'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { setWebDialogPresenter, type DialogRequest } from '@/lib/ui/dialog'

/** Draws `showDialog` requests on web; native platforms use `Alert` and render nothing here. */
export function DialogHost() {
  const { isRTL } = useI18n()
  const [request, setRequest] = useState<DialogRequest | null>(null)
  const resolveRef = useRef<((key: string | null) => void) | null>(null)

  const close = useCallback((key: string | null) => {
    resolveRef.current?.(key)
    resolveRef.current = null
    setRequest(null)
  }, [])

  useEffect(() => {
    if (Platform.OS !== 'web') return
    setWebDialogPresenter((next) => {
      resolveRef.current?.(null)
      setRequest(next)
      return new Promise((resolve) => {
        resolveRef.current = resolve
      })
    })
    return () => setWebDialogPresenter(null)
  }, [])

  if (!request) return null

  const dismiss = () => {
    if (request.cancelLabel) close(null)
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={s.backdrop}>
        <View style={s.box} testID="dialog">
          <Text style={[s.title, rtlText(isRTL)]}>{request.title}</Text>
          {request.message ? <Text style={[s.message, rtlText(isRTL)]}>{request.message}</Text> : null}
          {request.actions.map((action) => (
            <Button
              key={action.key}
              label={action.label}
              tone={action.tone ?? 'primary'}
              onPress={() => close(action.key)}
              testID={`dialog-${action.key}`}
            />
          ))}
          {request.cancelLabel ? (
            <Button label={request.cancelLabel} tone="plain" onPress={dismiss} testID="dialog-cancel" />
          ) : null}
        </View>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  box: {
    width: '100%',
    maxWidth: 420,
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  title: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  message: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted },
})
