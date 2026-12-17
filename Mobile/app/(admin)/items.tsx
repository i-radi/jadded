import React, { useCallback, useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DataQueue, Field } from '@/components/data/DataQueue'
import { DataTable, type DataTableColumn, type SortDirection } from '@/components/data/DataTable'
import { Badge } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { useKeysetPagination } from '@/hooks/useKeysetPagination'
import { listItems, updateItem, type ItemSummary } from '@/lib/services/items.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'

export default function AdminItemsScreen() {
  const { t } = useI18n()
  const [mode, setMode] = useState<'queue' | 'table'>('table')
  const [sortBy, setSortBy] = useState<string>('code')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')

  const fetchPage = useCallback((cursor: string | null, limit: number) => listItems({ cursor, limit }), [])
  const { items, loading, loadingMore, hasMore, error, loadMore } = useKeysetPagination<ItemSummary>({
    fetchPage,
    limit: 20,
    autoLoad: false,
  })

  const columns: Array<DataTableColumn<ItemSummary>> = [
    { key: 'code', title: t('items.code'), width: 120, sortable: true, render: (r) => r.code },
    { key: 'name', title: t('items.name'), width: 180, sortable: true, render: (r) => r.name },
    {
      key: 'status',
      title: t('items.status'),
      width: 110,
      render: (r) => <Badge label={r.status} tone={r.status === 'active' ? 'success' : 'neutral'} />,
    },
  ]

  const toggleBar = (
    <View style={s.toggleBar}>
      <TouchableOpacity
        style={[s.tab, mode === 'table' && s.tabActive]}
        onPress={() => setMode('table')}
      >
        <Text style={[s.tabTxt, mode === 'table' && s.tabTxtActive]}>{t('admin.viewTable')}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[s.tab, mode === 'queue' && s.tabActive]}
        onPress={() => setMode('queue')}
      >
        <Text style={[s.tabTxt, mode === 'queue' && s.tabTxtActive]}>{t('admin.viewQueue')}</Text>
      </TouchableOpacity>
    </View>
  )

  if (mode === 'queue') {
    return (
      <DataQueue<ItemSummary>
        title={t('admin.itemsQueue')}
        header={toggleBar}
        load={async () => (await listItems({ limit: 20 })).items}
        keyOf={(r) => r.id}
        empty={t('items.empty')}
        renderRow={(r) => (
          <>
            <Field label={t('items.code')} value={r.code} />
            <Field label={t('items.name')} value={r.name} />
            <Field label={t('items.status')} value={r.status} />
          </>
        )}
        actions={[
          {
            label: t('common.archive'),
            tone: 'danger',
            needsReason: true,
            when: (r) => r.status === 'active',
            run: (r) => updateItem(r.id, { name: r.name, description: r.description, status: 'archived' }),
          },
        ]}
      />
    )
  }

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <View style={s.container}>
        <Text style={s.title}>{t('admin.itemsQueue')}</Text>
        {toggleBar}
        <DataTable
          data={items}
          columns={columns}
          keyOf={(r) => r.id}
          loading={loading}
          error={error}
          emptyMessage={t('items.empty')}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onSortChange={(col, dir) => {
            setSortBy(col)
            setSortDirection(dir)
          }}
          hasMore={hasMore}
          loadingMore={loadingMore}
          onLoadMore={loadMore}
        />
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, padding: spacing.lg, gap: spacing.md },
  title: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  toggleBar: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.sm, backgroundColor: colors.mutedSurface },
  tabActive: { backgroundColor: colors.primary },
  tabTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  tabTxtActive: { color: colors.primaryText },
})
