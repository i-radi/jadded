import React from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Redirect, Stack } from 'expo-router'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { colors } from '@/lib/theme'

/** Gates every `/subscription` route, including deep links and notification taps. */
export default function SubscriptionLayout() {
  const { paidPlansEnabled, loading } = usePublicConfig()

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.background }} testID="subscription-gate-loading">
        <ActivityIndicator color={colors.primary} />
      </View>
    )
  }
  if (!paidPlansEnabled) return <Redirect href="/(tabs)" />
  return <Stack screenOptions={{ headerShown: false }} />
}
