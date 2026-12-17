import React, { useCallback, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowLeft } from 'phosphor-react-native'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { useI18n } from '@/contexts/I18nContext'
import { useFocusFetch } from '@/hooks/useFocusFetch'
import { ApiRequestError } from '@/lib/api/http'
import { rtlFlipIcon, rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts, radii, spacing } from '@/lib/theme'

export interface QueueAction<T> {
  label: string
  tone?: 'primary' | 'danger' | 'plain'
  needsReason?: boolean
  when?: (row: T) => boolean
  run: (row: T, reason: string) => Promise<unknown>
}

export interface DataQueueProps<T> {
  title: string
  subtitle?: string
  load: () => Promise<T[]>
  keyOf: (row: T) => string
  renderRow: (row: T) => React.ReactNode
  actions?: Array<QueueAction<T>>
  empty: string
  header?: React.ReactNode
  deps?: React.DependencyList
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
}

export function DataQueue<T>({
  title,
  subtitle,
  load,
  keyOf,
  renderRow,
  actions = [],
  empty,
  header,
  deps = [],
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: DataQueueProps<T>) {
  const router = useRouter()
  const { t, isRTL } = useI18n()
  const { data, loading, error, refetch } = useFocusFetch(load, deps)
  const [pending, setPending] = useState<{ action: QueueAction<T>; row: T } | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const execute = useCallback(
    async (action: QueueAction<T>, row: T, why: string) => {
      setBusy(true)
      setMessage(null)
      try {
        await action.run(row, why)
        setPending(null)
        setReason('')
        await refetch()
      } catch (e) {
        if (e instanceof ApiRequestError) {
          setMessage(e.message)
        } else {
          setMessage(e instanceof Error ? e.message : t('common.errorGeneric'))
        }
      } finally {
        setBusy(false)
      }
    },
    [refetch, t],
  )

  const press = (action: QueueAction<T>, row: T) => {
    if (action.needsReason) {
      setPending({ action, row })
      setReason('')
      setMessage(null)
    } else {
      void execute(action, row, '')
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <View style={s.head}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={s.back}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <ArrowLeft size={20} color={colors.text} style={rtlFlipIcon(isRTL)} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[s.title, rtlText(isRTL)]}>{title}</Text>
          <Text style={[s.sub, rtlText(isRTL)]}>{subtitle ?? String((data ?? []).length)}</Text>
        </View>
      </View>

      <KeyboardSafeView style={{ flex: 1 }} hasBottomSafeArea>
        {header}
        {error ? (
          <Text style={[s.error, rtlText(isRTL)]} testID="queue-error">
            {error}
          </Text>
        ) : null}
        {message && !pending ? <Text style={[s.error, rtlText(isRTL)]}>{message}</Text> : null}

        <FlatList
          data={data ?? []}
          keyExtractor={keyOf}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, gap: 10 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={refetch} />}
          ListEmptyComponent={
            !loading ? <Text style={[s.empty, rtlText(isRTL)]}>{empty}</Text> : <ActivityIndicator color={colors.primary} />
          }
          ListFooterComponent={
            hasMore && onLoadMore ? (
              <TouchableOpacity
                style={[s.btn, s.btnPlain, { alignSelf: 'center', marginTop: 8 }]}
                disabled={loadingMore}
                onPress={onLoadMore}
                testID="queue-load-more"
              >
                {loadingMore ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Text style={[s.btnTxt, { color: colors.text }]}>{t('common.loadMore')}</Text>
                )}
              </TouchableOpacity>
            ) : null
          }
          renderItem={({ item }) => (
            <View style={s.card} testID={`row-${keyOf(item)}`}>
              {renderRow(item)}
              {actions.length > 0 ? (
                <View style={s.actions}>
                  {actions
                    .filter((a) => !a.when || a.when(item))
                    .map((a) => (
                      <TouchableOpacity
                        key={a.label}
                        style={[s.btn, a.tone === 'danger' && s.btnDanger, a.tone === 'plain' && s.btnPlain]}
                        disabled={busy}
                        onPress={() => press(a, item)}
                        testID={`action-${a.label}`}
                      >
                        <Text style={[s.btnTxt, a.tone === 'plain' && { color: colors.text }]}>{a.label}</Text>
                      </TouchableOpacity>
                    ))}
                </View>
              ) : null}
            </View>
          )}
        />
      </KeyboardSafeView>

      <Modal visible={!!pending} transparent statusBarTranslucent animationType="slide" onRequestClose={() => setPending(null)}>
        <KeyboardSafeView hasBottomSafeArea={false} style={s.overlay}>
          <View style={s.sheet}>
            <KeyboardSafeScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              <Text style={[s.sheetTitle, rtlText(isRTL)]}>{pending?.action.label}</Text>
              <TextInput
                style={[s.reason, rtlText(isRTL)]}
                value={reason}
                onChangeText={setReason}
                placeholder={t('common.confirm')}
                multiline
                testID="queue-reason"
              />
              {message ? <Text style={[s.error, rtlText(isRTL)]}>{message}</Text> : null}
              <View style={s.actions}>
                <TouchableOpacity style={[s.btn, s.btnPlain]} onPress={() => setPending(null)}>
                  <Text style={[s.btnTxt, { color: colors.text }]}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.btn, (!reason.trim() || busy) && { opacity: 0.4 }]}
                  disabled={!reason.trim() || busy}
                  onPress={() => pending && void execute(pending.action, pending.row, reason.trim())}
                  testID="queue-confirm"
                >
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTxt}>{t('common.confirm')}</Text>}
                </TouchableOpacity>
              </View>
            </KeyboardSafeScrollView>
          </View>
        </KeyboardSafeView>
      </Modal>
    </SafeAreaView>
  )
}

export function Field({ label, value }: { label: string; value: string | null | undefined }) {
  const { isRTL } = useI18n()
  if (!value) return null
  return (
    <Text style={[s.field, rtlText(isRTL)]}>
      <Text style={s.fieldLabel}>{label}: </Text>
      {value}
    </Text>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, paddingTop: 8 },
  back: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted },
  error: { color: colors.danger, fontFamily: fonts.medium, fontSize: 12.5, paddingHorizontal: spacing.lg, paddingTop: 6 },
  empty: { textAlign: 'center', color: colors.textMuted, fontFamily: fonts.regular, marginTop: 30 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 14,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  field: { fontFamily: fonts.regular, fontSize: 13, color: colors.text },
  fieldLabel: { fontFamily: fonts.semibold, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  btn: { backgroundColor: colors.primary, borderRadius: radii.sm, paddingVertical: 9, paddingHorizontal: 14 },
  btnDanger: { backgroundColor: colors.danger },
  btnPlain: { backgroundColor: colors.mutedSurface },
  btnTxt: { color: colors.primaryText, fontFamily: fonts.semibold, fontSize: 13 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, gap: 10 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  reason: {
    minHeight: 70,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: 10,
    textAlignVertical: 'top',
    fontFamily: fonts.regular,
  },
})
