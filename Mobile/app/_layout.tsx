import React from 'react'
import { Stack } from 'expo-router'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { PushNotificationRouter } from '@/components/push/PushNotificationRouter'
import { AppErrorBoundary } from '@/components/ui/Primitives'
import { AuthProvider } from '@/contexts/AuthContext'
import { I18nProvider } from '@/contexts/I18nContext'

export default function RootLayout() {
  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <I18nProvider>
          <AuthProvider>
            <Stack screenOptions={{ headerShown: false }} />
            <PushNotificationRouter />
          </AuthProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  )
}
