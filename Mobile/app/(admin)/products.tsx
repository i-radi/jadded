import React, { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DataTable, type DataTableColumn, type SortDirection } from '@/components/data/DataTable'
import { Badge } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { useKeysetPagination } from '@/hooks/useKeysetPagination'
import { listProducts, type ProductSummary } from '@/lib/services/products.service'
import { colors, fonts, spacing } from '@/lib/theme'

export default function AdminProductsScreen() {
  const { t } = useI18n()
  const [sortBy, setSortBy] = useState<string>('sku')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')

  const fetchPage = useCallback((cursor: string | null, limit: number) => listProducts({ cursor, limit }), [])
  const { items, loading, loadingMore, hasMore, error, loadMore } = useKeysetPagination<ProductSummary>({
    fetchPage,
    limit: 20,
    autoLoad: false,
  })

  const columns: Array<DataTableColumn<ProductSummary>> = [
    { key: 'sku', title: t('products.sku'), width: 110, sortable: true, render: (r) => r.sku },
    { key: 'name', title: t('products.name'), width: 170, sortable: true, render: (r) => r.name },
    { key: 'category', title: t('products.category'), width: 110, render: (r) => r.category },
    { key: 'price', title: t('products.price'), width: 90, render: (r) => `${r.price} ${r.currency}` },
    {
      key: 'inStock',
      title: t('items.status'),
      width: 110,
      render: (r) => (
        <Badge
          label={r.inStock ? t('products.inStock') : t('products.outOfStock')}
          tone={r.inStock ? 'success' : 'neutral'}
        />
      ),
    },
  ]

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <View style={s.container}>
        <Text style={s.title}>{t('admin.productsTable')}</Text>
        <DataTable
          data={items}
          columns={columns}
          keyOf={(r) => r.id}
          loading={loading}
          error={error}
          emptyMessage={t('products.empty')}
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
})
