import { Tabs } from 'expo-router'
import { Heart, House, SquaresFour, User } from 'phosphor-react-native'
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
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ color, size, focused }) => <House color={color} size={size} weight={focused ? 'fill' : 'regular'} />,
        }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: t('tabs.favorites'),
          tabBarIcon: ({ color, size, focused }) => <Heart color={color} size={size} weight={focused ? 'fill' : 'regular'} />,
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: t('tabs.catalog'),
          tabBarIcon: ({ color, size, focused }) => (
            <SquaresFour color={color} size={size} weight={focused ? 'fill' : 'regular'} />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: t('tabs.account'),
          tabBarIcon: ({ color, size, focused }) => <User color={color} size={size} weight={focused ? 'fill' : 'regular'} />,
        }}
      />
    </Tabs>
  )
}
