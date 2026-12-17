import { Tabs } from 'expo-router'
import { useI18n } from '@/contexts/I18nContext'
import { colors } from '@/lib/theme'

export default function TabsLayout() {
  const { t } = useI18n()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="products" options={{ title: t('tabs.catalog') }} />
      <Tabs.Screen name="account" options={{ title: t('tabs.account') }} />
    </Tabs>
  )
}
