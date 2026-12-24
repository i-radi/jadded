import React from 'react'
import { Text, TouchableOpacity, View } from 'react-native'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import { usePagedList } from '@/hooks/usePagedList'
import type { PagedResult } from '@/lib/types/api.types'

interface Row {
  id: string
}

type Fetch = (page: number, pageSize: number) => Promise<PagedResult<Row>>

const keyOf = (row: Row) => row.id

function Harness({ fetchPage, enabled = true }: { fetchPage: Fetch; enabled?: boolean }) {
  const { items, hasMore, settled, error, loadMore, refresh } = usePagedList<Row>({
    fetchPage,
    keyOf,
    pageSize: 2,
    enabled,
  })
  return (
    <View>
      <Text testID="ids">{items.map((i) => i.id).join(',')}</Text>
      <Text testID="has-more">{String(hasMore)}</Text>
      <Text testID="settled">{String(settled)}</Text>
      <Text testID="error">{error ?? ''}</Text>
      <TouchableOpacity testID="btn-more" onPress={() => void loadMore()} />
      <TouchableOpacity testID="btn-refresh" onPress={() => void refresh()} />
    </View>
  )
}

describe('usePagedList', () => {
  it('loads page 1, appends later pages without duplicates and stops at totalCount', async () => {
    const fetchPage: jest.MockedFunction<Fetch> = jest
      .fn()
      .mockResolvedValueOnce({ items: [{ id: 'a' }, { id: 'b' }], page: 1, pageSize: 2, totalCount: 3 })
      // 'b' shifted onto page 2 because a new row was inserted meanwhile.
      .mockResolvedValueOnce({ items: [{ id: 'b' }, { id: 'c' }], page: 2, pageSize: 2, totalCount: 3 })

    const { getByTestId } = await render(<Harness fetchPage={fetchPage} />)

    await waitFor(() => expect(getByTestId('ids').props.children).toBe('a,b'))
    expect(fetchPage).toHaveBeenCalledWith(1, 2)
    expect(getByTestId('has-more').props.children).toBe('true')
    expect(getByTestId('settled').props.children).toBe('true')

    await fireEvent.press(getByTestId('btn-more'))
    await waitFor(() => expect(getByTestId('ids').props.children).toBe('a,b,c'))
    expect(fetchPage).toHaveBeenLastCalledWith(2, 2)
    expect(getByTestId('has-more').props.children).toBe('false')

    await fireEvent.press(getByTestId('btn-more'))
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })

  it('does not fetch while disabled and restarts from page 1 when the query changes', async () => {
    const first: jest.MockedFunction<Fetch> = jest
      .fn()
      .mockResolvedValue({ items: [{ id: 'a' }], page: 1, pageSize: 2, totalCount: 1 })
    const second: jest.MockedFunction<Fetch> = jest
      .fn()
      .mockResolvedValue({ items: [{ id: 'z' }], page: 1, pageSize: 2, totalCount: 1 })

    const { getByTestId, rerender } = await render(<Harness fetchPage={first} enabled={false} />)
    expect(first).not.toHaveBeenCalled()
    expect(getByTestId('settled').props.children).toBe('false')

    await rerender(<Harness fetchPage={first} />)
    await waitFor(() => expect(getByTestId('ids').props.children).toBe('a'))

    await rerender(<Harness fetchPage={second} />)
    await waitFor(() => expect(getByTestId('ids').props.children).toBe('z'))
    expect(second).toHaveBeenCalledWith(1, 2)
  })

  it('drops a late answer from an outdated query', async () => {
    let resolveSlow: (value: PagedResult<Row>) => void = () => {}
    const slow: Fetch = () =>
      new Promise((resolve) => {
        resolveSlow = resolve
      })
    const fast: Fetch = async () => ({ items: [{ id: 'new' }], page: 1, pageSize: 2, totalCount: 1 })

    const { getByTestId, rerender } = await render(<Harness fetchPage={slow} />)
    await rerender(<Harness fetchPage={fast} />)
    await waitFor(() => expect(getByTestId('ids').props.children).toBe('new'))

    await act(async () => {
      resolveSlow({ items: [{ id: 'old' }], page: 1, pageSize: 2, totalCount: 1 })
    })
    expect(getByTestId('ids').props.children).toBe('new')
  })

  it('reports an error and settles when the first page fails', async () => {
    const fetchPage: Fetch = jest.fn().mockRejectedValue(new Error('boom'))

    const { getByTestId } = await render(<Harness fetchPage={fetchPage} />)

    await waitFor(() => expect(getByTestId('error').props.children).toBe('boom'))
    expect(getByTestId('settled').props.children).toBe('true')
    expect(getByTestId('ids').props.children).toBe('')
  })
})
