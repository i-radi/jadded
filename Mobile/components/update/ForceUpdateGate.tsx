import React from 'react'
import { Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native'
import Constants from 'expo-constants'
import { Button } from '@/components/ui/Button'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { colors, fonts, spacing } from '@/lib/theme'
import { isVersionLower } from '@/lib/utils/version'

/** Whether this build is older than the server's minimum, and where to update it. */
export function useForceUpdate() {
  const config = usePublicConfig()

  const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null
  const minimum = platform === 'ios' ? config.minVersionIos : platform === 'android' ? config.minVersionAndroid : null
  const storeUrl = (platform === 'ios' ? config.storeUrlIos : config.storeUrlAndroid)?.trim() ?? ''
  const blocked = platform !== null && isVersionLower(Constants.expoConfig?.version, minimum)

  return { blocked, storeUrl }
}

/** Covers the app when this build is older than the server's minimum for the platform. */
export function ForceUpdateGate({ children }: { children: React.ReactNode }) {
  const { t } = useI18n()
  const { blocked, storeUrl } = useForceUpdate()

  return (
    <>
      {children}
      {blocked ? (
        <Modal visible animationType="fade" onRequestClose={() => {}}>
          <View style={s.screen} testID="force-update">
            <Text style={s.title}>{t('update.title')}</Text>
            <Text style={s.body}>{t('update.body')}</Text>
            {storeUrl.startsWith('https://') ? (
              <Button
                label={t('update.button')}
                onPress={() => void Linking.openURL(storeUrl).catch(() => {})}
                testID="force-update-button"
              />
            ) : null}
          </View>
        </Modal>
      ) : null}
    </>
  )
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
})
