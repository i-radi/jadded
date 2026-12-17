import React from 'react'
import { Text, TouchableOpacity, View } from 'react-native'
import { fireEvent, render } from '@testing-library/react-native'
import { DataTable, type DataTableColumn } from '@/components/data/DataTable'
import { I18nProvider } from '@/contexts/I18nContext'
import { useKeysetPagination } from '@/hooks/useKeysetPagination'
import type { KeysetPage } from '@/lib/types/api.types'

interface Row {
  id: string
  code: string
  name: string
}

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>

function KeysetHarness({ fetchPage }: { fetchPage: (cursor: string | null, limit: number) => Promise<KeysetPage<Row>> }) {
  const { items, hasMore, refresh, loadMore } = useKeysetPagination<Row>({ fetchPage, limit: 1, autoLoad: false })
  return (
    <View>
      <Text testID="count">{items.length}</Text>
      <Text testID="has-more">{String(hasMore)}</Text>
      <TouchableOpacity testID="btn-refresh" onPress={() => void refresh()} />
      <TouchableOpacity testID="btn-more" onPress={() => void loadMore()} />
    </View>
  )
}

describe('DataTable and useKeysetPagination', () => {
  it('renders rows, triggers sort, and handles offset pagination', async () => {
    const onSortChange = jest.fn()
    const onPageChange = jest.fn()
    const columns: Array<DataTableColumn<Row>> = [
      { key: 'code', title: 'Code', sortable: true, render: (r) => r.code },
      { key: 'name', title: 'Name', render: (r) => r.name },
    ]

    const { getByText, getByTestId } = await render(
      <DataTable<Row>
        data={[{ id: '1', code: 'SKU-1', name: 'Widget' }]}
        columns={columns}
        keyOf={(r) => r.id}
        sortBy="code"
        sortDirection="asc"
        onSortChange={onSortChange}
        page={1}
        pageSize={10}
        total={25}
        onPageChange={onPageChange}
      />,
      { wrapper },
    )

    expect(getByText('SKU-1')).toBeTruthy()
    expect(getByText('Widget')).toBeTruthy()
    expect(getByTestId('table-page-info').props.children).toBe('Page 1 of 3')

    await fireEvent.press(getByTestId('col-code'))
    expect(onSortChange).toHaveBeenCalledWith('code', 'desc')

    await fireEvent.press(getByTestId('table-next-page'))
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('loads initial page and appends next page with useKeysetPagination', async () => {
    const fetchPage = jest
      .fn()
      .mockResolvedValueOnce({ items: [{ id: '1', code: 'A', name: 'One' }], nextCursor: 'c1' })
      .mockResolvedValueOnce({ items: [{ id: '2', code: 'B', name: 'Two' }], nextCursor: null })

    const { getByTestId } = await render(<KeysetHarness fetchPage={fetchPage} />, { wrapper })

    await fireEvent.press(getByTestId('btn-refresh'))
    expect(getByTestId('count').props.children).toBe(1)
    expect(getByTestId('has-more').props.children).toBe('true')

    await fireEvent.press(getByTestId('btn-more'))
    expect(getByTestId('count').props.children).toBe(2)
    expect(getByTestId('has-more').props.children).toBe('false')
  })
})
