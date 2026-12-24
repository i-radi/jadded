import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AuthGuard } from '@/components/AuthGuard'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Primitives'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { usePagedList } from '@/hooks/usePagedList'
import { emitBlockChanged, subscribeBlockChanged } from '@/lib/blocks-events'
import { rtlText } from '@/lib/i18n/rtl-style'
import { listBlockedUsers, unblockUser, type BlockedUser } from '@/lib/services/blocks.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { confirm } from '@/lib/ui/dialog'
import { describeApiError } from '@/lib/utils/auth-errors'

const PAGE_SIZE = 20

const keyOfBlocked = (item: BlockedUser) => item.userId
const fetchBlockedPage = (page: number, pageSize: number) => listBlockedUsers({ page, pageSize })

export default function BlockedUsersScreen() {
  const router = useRouter()
  const { t, isRTL } = useI18n()
  const { session, loading: authLoading } = useAuth()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { items, setItems, settled, loading, refreshing, error, refresh, reload, loadMore } = usePagedList<BlockedUser>({
    fetchPage: fetchBlockedPage,
    keyOf: keyOfBlocked,
    pageSize: PAGE_SIZE,
    enabled: Boolean(session) && !authLoading,
  })

  // Offset paging: after an unblock the pages shift, so start again from the first one.
  useEffect(
    () =>
      subscribeBlockChanged((userId, blocked) => {
        if (!blocked) setItems((prev) => prev.filter((item) => item.userId !== userId))
        void refresh()
      }),
    [refresh, setItems],
  )

  const handleUnblock = useCallback(
    async (user: BlockedUser) => {
      const agreed = await confirm({
        title: t('block.unblockTitle', { name: user.displayName }),
        message: t('block.unblockMessage'),
        confirmLabel: t('block.unblock'),
        cancelLabel: t('common.cancel'),
      })
      if (!agreed) return
      setBusyId(user.userId)
      setErrorMsg(null)
      try {
        await unblockUser(user.userId)
        emitBlockChanged(user.userId, false)
      } catch (err) {
        setErrorMsg(describeApiError(err, t))
      } finally {
        setBusyId(null)
      }
    },
    [t],
  )

  return (
    <AuthGuard returnTo="/account/blocked">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/account'))}>
            <Text style={s.back}>{t('common.back')}</Text>
          </TouchableOpacity>
          <Text style={[s.title, rtlText(isRTL)]}>{t('block.listTitle')}</Text>
        </View>

        {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}

        {!settled || (loading && items.length === 0) ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={keyOfBlocked}
            contentContainerStyle={s.list}
            refreshControl={<RefreshControl refreshing={refreshing || loading} onRefresh={refresh} />}
            onEndReached={() => void loadMore()}
            onEndReachedThreshold={0.5}
            renderItem={({ item }) => (
              <Card style={s.row}>
                <UserAvatar name={item.displayName} avatarUrl={item.avatarUrl} size={40} />
                <Text style={[s.name, rtlText(isRTL)]}>{item.displayName}</Text>
                <Button
                  label={t('block.unblock')}
                  tone="plain"
                  onPress={() => void handleUnblock(item)}
                  loading={busyId === item.userId}
                  disabled={busyId !== null}
                  testID={`unblock-${item.userId}`}
                />
              </Card>
            )}
            ListEmptyComponent={
              error ? (
                <Card style={s.state}>
                  <Text style={[s.stateTxt, rtlText(isRTL)]}>{t('block.loadFailed')}</Text>
                  <Button label={t('common.retry')} onPress={() => void reload()} />
                </Card>
              ) : (
                <Card style={s.state}>
                  <Text style={[s.stateTxt, rtlText(isRTL)]} testID="blocked-empty">
                    {t('block.empty')}
                  </Text>
                </Card>
              )
            }
          />
        )}
      </SafeAreaView>
    </AuthGuard>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  back: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 20, color: colors.text },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  name: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  state: { gap: spacing.md, alignItems: 'center' },
  stateTxt: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 13, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
})
