import React from 'react'
import { Stack } from 'expo-router'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { LanguageSync } from '@/components/i18n/LanguageSync'
import { TermsGate } from '@/components/legal/TermsGate'
import { PushNotificationRouter } from '@/components/push/PushNotificationRouter'
import { DialogHost } from '@/components/ui/DialogHost'
import { AppErrorBoundary } from '@/components/ui/Primitives'
import { ForceUpdateGate } from '@/components/update/ForceUpdateGate'
import { AuthProvider } from '@/contexts/AuthContext'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'
import { initSentry } from '@/lib/observability/sentry'

// Before the first render, so start-up crashes are reported too. No-op without a DSN.
initSentry()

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
              <TermsGate />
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
