import React from 'react'
import { Stack } from 'expo-router'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { LanguageSync } from '@/components/i18n/LanguageSync'
import { PushNotificationRouter } from '@/components/push/PushNotificationRouter'
import { AppErrorBoundary } from '@/components/ui/Primitives'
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
              <Stack screenOptions={{ headerShown: false }} />
              <PushNotificationRouter />
              <LanguageSync />
            </AuthProvider>
          </PublicConfigProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  )
}
