import React from 'react'
import { Redirect, type Href } from 'expo-router'
import { ActivityIndicator, View } from 'react-native'
import { useAuth } from '@/contexts/AuthContext'
import { colors } from '@/lib/theme'

/** `returnTo` is the in-app path to come back to after signing in. */
export function AuthGuard({ children, returnTo }: { children: React.ReactNode; returnTo?: string }) {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    )
  }

  if (!session) {
    return <Redirect href={returnTo ? ({ pathname: '/(auth)/login', params: { returnTo } } as Href) : '/(auth)/login'} />
  }

  return <>{children}</>
}
