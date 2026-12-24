import React, { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Redirect, Stack } from 'expo-router'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { colors } from '@/lib/theme'

/** Gates every `/subscription` route, including deep links and notification taps. */
export default function SubscriptionLayout() {
  const { paidPlansEnabled, loading } = usePublicConfig()
  // The config is re-read when the app returns from the payment provider. Whoever is already inside stays,
  // so a flag switched off mid-payment cannot eject them before they see the result.
  const [admitted, setAdmitted] = useState(false)
  if (paidPlansEnabled && !admitted) setAdmitted(true)

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.background }} testID="subscription-gate-loading">
        <ActivityIndicator color={colors.primary} />
      </View>
    )
  }
  if (!paidPlansEnabled && !admitted) return <Redirect href="/(tabs)" />
  return <Stack screenOptions={{ headerShown: false }} />
}
