import React, { useCallback } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { GeoSelectorBar } from '@/components/geo/GeoSelectorBar'
import { Badge, Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { useKeysetPagination } from '@/hooks/useKeysetPagination'
import { rtlText } from '@/lib/i18n/rtl-style'
import { listItems, type ItemSummary } from '@/lib/services/items.service'
import { colors, fonts, spacing } from '@/lib/theme'

export default function ItemsFeedScreen() {
  const router = useRouter()
  const { t, isRTL } = useI18n()

  const fetchPage = useCallback((cursor: string | null, limit: number) => listItems({ cursor, limit }), [])
  const { items, loading, loadingMore, hasMore, error, refresh, loadMore } = useKeysetPagination<ItemSummary>({
    fetchPage,
    limit: 20,
    autoLoad: false,
  })

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <View style={s.header}>
        <Text style={[s.title, rtlText(isRTL)]}>{t('brand.name')}</Text>
        <View style={s.headerActions}>
          <TouchableOpacity onPress={() => router.push('/listings/mine')}>
            <Text style={s.link}>{t('listings.myListings')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.sellBtn} onPress={() => router.push('/listings/create')}>
            <Text style={s.sellBtnTxt}>{t('listings.sellItem')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/(tabs)/account')}>
            <Text style={s.link}>{t('account.title')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <GeoSelectorBar />

      {error ? <Text style={[s.error, rtlText(isRTL)]}>{error}</Text> : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
        ListEmptyComponent={<Text style={[s.empty, rtlText(isRTL)]}>{t('items.empty')}</Text>}
        ListFooterComponent={
          hasMore ? (
            <TouchableOpacity style={s.moreBtn} disabled={loadingMore} onPress={loadMore}>
              {loadingMore ? <ActivityIndicator color={colors.primary} /> : <Text style={s.link}>{t('common.loadMore')}</Text>}
            </TouchableOpacity>
          ) : null
        }
        renderItem={({ item }) => (
          <Card style={{ gap: 6 }}>
            <View style={s.rowBetween}>
              <Text style={[s.itemTitle, rtlText(isRTL)]}>{item.name}</Text>
              <Badge label={item.status} tone={item.status === 'active' ? 'success' : 'neutral'} />
            </View>
            <Text style={[s.code, rtlText(isRTL)]}>{item.code}</Text>
          </Card>
        )}
      />
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sellBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 8,
  },
  sellBtnTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primaryText },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  error: { color: colors.danger, paddingHorizontal: spacing.lg, fontSize: 13 },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 32 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  code: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted },
  moreBtn: { alignItems: 'center', paddingVertical: spacing.md },
})
