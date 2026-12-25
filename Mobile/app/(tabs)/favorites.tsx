import React, { useCallback, useEffect, useRef } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ListingCard, ListingCardSkeleton } from '@/components/listings/ListingCard'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { useFavoriteToggle } from '@/hooks/useFavoriteToggle'
import { useLoginRedirect } from '@/hooks/useLoginRedirect'
import { usePagedList } from '@/hooks/usePagedList'
import { subscribeBlockChanged } from '@/lib/blocks-events'
import { subscribeFavoriteChanged } from '@/lib/favorites-events'
import { rtlText } from '@/lib/i18n/rtl-style'
import { listFavorites } from '@/lib/services/favorites.service'
import type { PublicListingSummary } from '@/lib/services/listings.service'
import { colors, fonts, spacing } from '@/lib/theme'

const PAGE_SIZE = 20
const RETURN_TO = '/(tabs)/favorites'
const SKELETON_KEYS = ['sk-1', 'sk-2']

const keyOfListing = (item: PublicListingSummary) => item.id
const fetchFavoritesPage = (page: number, pageSize: number) => listFavorites({ page, pageSize })

export default function FavoritesScreen() {
  const router = useRouter()
  const { t, isRTL } = useI18n()
  const { session, loading: authLoading } = useAuth()
  const goToLogin = useLoginRedirect()
  const signedIn = Boolean(session)

  const { items, setItems, settled, loading, refreshing, loadingMore, hasMore, error, refresh, reload, loadMore } =
    usePagedList<PublicListingSummary>({
      fetchPage: fetchFavoritesPage,
      keyOf: keyOfListing,
      pageSize: PAGE_SIZE,
      enabled: signedIn && !authLoading,
    })

  // A listing hearted elsewhere is not in this list yet, so the next focus reloads it.
  const stale = useRef(false)
  const focused = useRef(false)

  useEffect(
    () =>
      subscribeFavoriteChanged((listingId, isFavorite) => {
        if (isFavorite) {
          // Also covers a failed removal being rolled back while this tab is open.
          if (focused.current) void refresh()
          else stale.current = true
        } else {
          setItems((prev) => prev.filter((item) => item.id !== listingId))
        }
      }),
    [refresh, setItems],
  )

  useEffect(
    () =>
      subscribeBlockChanged(() => {
        if (signedIn && settled) void refresh()
      }),
    [refresh, settled, signedIn],
  )

  useEffect(() => {
    if (!signedIn) setItems([])
  }, [signedIn, setItems])

  useFocusEffect(
    useCallback(() => {
      focused.current = true
      if (stale.current && signedIn) {
        stale.current = false
        void refresh()
      }
      return () => {
        focused.current = false
      }
    }, [refresh, signedIn]),
  )

  const { toggleFavorite, busyIds } = useFavoriteToggle(RETURN_TO)

  const openListing = useCallback(
    (item: PublicListingSummary) => {
      router.push({ pathname: '/listings/[id]', params: { id: item.id } } as Href)
    },
    [router],
  )

  // Every row here is a favorite, so the heart acts as "remove".
  const handleRemove = useCallback(
    (item: PublicListingSummary) => {
      void toggleFavorite(item.id, true)
    },
    [toggleFavorite],
  )

  const showSkeleton = signedIn && (!settled || loading) && items.length === 0

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <Text style={[s.title, rtlText(isRTL)]}>{t('favorites.title')}</Text>
      </View>

      {authLoading ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : !signedIn ? (
        <View style={s.list}>
          <Card style={s.stateCard}>
            <Text style={[s.stateTxt, rtlText(isRTL)]} testID="favorites-signin-prompt">
              {t('favorites.signInPrompt')}
            </Text>
            <Button label={t('auth.signIn')} onPress={() => goToLogin(RETURN_TO)} testID="favorites-signin" />
          </Card>
        </View>
      ) : showSkeleton ? (
        <View style={s.list}>
          {SKELETON_KEYS.map((key) => (
            <ListingCardSkeleton key={key} />
          ))}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={keyOfListing}
          contentContainerStyle={s.list}
          refreshControl={
            <RefreshControl refreshing={refreshing || loading} onRefresh={refresh} tintColor={colors.primary} />
          }
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => (
            <ListingCard
              item={{ ...item, isFavorite: true }}
              onPress={openListing}
              onToggleFavorite={handleRemove}
              favoriteBusy={busyIds.has(item.id)}
            />
          )}
          ListEmptyComponent={
            error ? (
              <Card style={s.stateCard}>
                <Text style={[s.stateTxt, rtlText(isRTL)]}>{t('discovery.loadError')}</Text>
                <Button label={t('common.retry')} onPress={() => void reload()} />
              </Card>
            ) : (
              <Card style={s.stateCard}>
                <Text style={[s.stateTxt, rtlText(isRTL)]} testID="favorites-empty">
                  {t('favorites.empty')}
                </Text>
                <Button label={t('favorites.browse')} tone="plain" onPress={() => router.push('/(tabs)')} />
              </Card>
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={s.footer}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : hasMore ? (
              <View style={s.footer} />
            ) : null
          }
        />
      )}
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  title: { fontFamily: fonts.display, fontSize: 22, fontWeight: '700', color: colors.text },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  stateCard: { gap: spacing.md, alignItems: 'center', marginTop: spacing.lg },
  stateTxt: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  footer: { alignItems: 'center', paddingVertical: spacing.md, minHeight: 44 },
})
