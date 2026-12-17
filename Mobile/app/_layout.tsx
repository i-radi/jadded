import React from 'react'
import { Stack } from 'expo-router'
import { SafeAreaProvider } from 'react-native-safe-area-context'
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
          </AuthProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  )
}
