import React from 'react'
import { Stack } from 'expo-router'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { LanguageSync } from '@/components/i18n/LanguageSync'
import { PushNotificationRouter } from '@/components/push/PushNotificationRouter'
import { DialogHost } from '@/components/ui/DialogHost'
import { AppErrorBoundary } from '@/components/ui/Primitives'
import { ForceUpdateGate } from '@/components/update/ForceUpdateGate'
import { AuthProvider } from '@/contexts/AuthContext'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'

export default function RootLayout() {
  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <I18nProvider>
          <PublicConfigProvider>
            <AuthProvider>
              <ForceUpdateGate>
                <Stack screenOptions={{ headerShown: false }} />
              </ForceUpdateGate>
              <DialogHost />
              <PushNotificationRouter />
              <LanguageSync />
            </AuthProvider>
          </PublicConfigProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  )
}
