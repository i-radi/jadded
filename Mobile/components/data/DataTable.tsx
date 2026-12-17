import React from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts, radii, spacing } from '@/lib/theme'

export type SortDirection = 'asc' | 'desc'

export interface DataTableColumn<T> {
  key: string
  title: string
  width?: number
  sortable?: boolean
  align?: 'left' | 'center' | 'right'
  render: (row: T) => React.ReactNode
}

export interface DataTableProps<T> {
  data: T[]
  columns: Array<DataTableColumn<T>>
  keyOf: (row: T) => string
  loading?: boolean
  error?: string | null
  emptyMessage?: string
  sortBy?: string
  sortDirection?: SortDirection
  onSortChange?: (columnKey: string, nextDirection: SortDirection) => void
  onRowPress?: (row: T) => void
  // Keyset pagination
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  // Offset pagination
  page?: number
  pageSize?: number
  total?: number
  onPageChange?: (nextPage: number) => void
}

export function DataTable<T>({
  data,
  columns,
  keyOf,
  loading = false,
  error = null,
  emptyMessage,
  sortBy,
  sortDirection = 'asc',
  onSortChange,
  onRowPress,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  page,
  pageSize,
  total,
  onPageChange,
}: DataTableProps<T>) {
  const { t, isRTL } = useI18n()

  const handleSort = (col: DataTableColumn<T>) => {
    if (!col.sortable || !onSortChange) return
    const nextDir: SortDirection = sortBy === col.key && sortDirection === 'asc' ? 'desc' : 'asc'
    onSortChange(col.key, nextDir)
  }

  const totalPages = page && pageSize && total !== undefined ? Math.max(1, Math.ceil(total / pageSize)) : null

  return (
    <View style={s.wrapper}>
      {error ? (
        <Text style={[s.error, rtlText(isRTL)]} testID="table-error">
          {error}
        </Text>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View style={s.table}>
          <View style={s.headerRow}>
            {columns.map((col) => {
              const active = sortBy === col.key
              return (
                <TouchableOpacity
                  key={col.key}
                  disabled={!col.sortable || !onSortChange}
                  onPress={() => handleSort(col)}
                  style={[s.cell, { width: col.width ?? 140 }]}
                  testID={`col-${col.key}`}
                >
                  <Text style={[s.headerText, rtlText(isRTL), col.align ? { textAlign: col.align } : null]}>
                    {col.title}
                    {active ? (sortDirection === 'asc' ? ' ▲' : ' ▼') : ''}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </View>

          {loading ? (
            <View style={s.centerBox}>
              <ActivityIndicator color={colors.primary} testID="table-loading" />
            </View>
          ) : data.length === 0 ? (
            <View style={s.centerBox}>
              <Text style={[s.emptyText, rtlText(isRTL)]} testID="table-empty">
                {emptyMessage ?? t('common.noResults')}
              </Text>
            </View>
          ) : (
            data.map((row, idx) => {
              const RowContainer = onRowPress ? TouchableOpacity : View
              return (
                <RowContainer
                  key={keyOf(row)}
                  onPress={onRowPress ? () => onRowPress(row) : undefined}
                  style={[s.dataRow, idx % 2 === 1 && s.zebraRow]}
                  testID={`table-row-${keyOf(row)}`}
                >
                  {columns.map((col) => {
                    const rendered = col.render(row)
                    return (
                      <View key={col.key} style={[s.cell, { width: col.width ?? 140 }]}>
                        {typeof rendered === 'string' || typeof rendered === 'number' ? (
                          <Text style={[s.cellText, rtlText(isRTL), col.align ? { textAlign: col.align } : null]}>
                            {String(rendered)}
                          </Text>
                        ) : (
                          rendered
                        )}
                      </View>
                    )
                  })}
                </RowContainer>
              )
            })
          )}
        </View>
      </ScrollView>

      {hasMore && onLoadMore ? (
        <View style={s.footer}>
          <TouchableOpacity
            style={s.pageBtn}
            disabled={loadingMore}
            onPress={onLoadMore}
            testID="table-load-more"
          >
            {loadingMore ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Text style={s.pageBtnText}>{t('common.loadMore')}</Text>
            )}
          </TouchableOpacity>
        </View>
      ) : null}

      {totalPages !== null && page !== undefined && onPageChange ? (
        <View style={s.footer}>
          <TouchableOpacity
            style={[s.pageBtn, page <= 1 && s.pageBtnDisabled]}
            disabled={page <= 1}
            onPress={() => onPageChange(page - 1)}
            testID="table-prev-page"
          >
            <Text style={s.pageBtnText}>{t('common.prev')}</Text>
          </TouchableOpacity>
          <Text style={s.pageInfo} testID="table-page-info">
            {t('common.pageOf', { page, total: totalPages })}
          </Text>
          <TouchableOpacity
            style={[s.pageBtn, page >= totalPages && s.pageBtnDisabled]}
            disabled={page >= totalPages}
            onPress={() => onPageChange(page + 1)}
            testID="table-next-page"
          >
            <Text style={s.pageBtnText}>{t('common.next')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  )
}

const s = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  table: { minWidth: '100%' },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: colors.mutedSurface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dataRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    alignItems: 'center',
  },
  zebraRow: { backgroundColor: '#FAFCFF' },
  cell: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    justifyContent: 'center',
  },
  headerText: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.textMuted,
  },
  cellText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.text,
  },
  centerBox: { padding: spacing.xl, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.textMuted },
  error: { color: colors.danger, fontFamily: fonts.medium, fontSize: 12.5, padding: spacing.md },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pageBtn: {
    backgroundColor: colors.mutedSurface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  pageBtnDisabled: { opacity: 0.4 },
  pageBtnText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.text },
  pageInfo: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.textMuted },
})
