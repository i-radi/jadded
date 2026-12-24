import { useCallback, useEffect, useRef, useState } from 'react'
import type { PagedResult } from '@/lib/types/api.types'

export interface UsePagedListOptions<T> {
  /** Changing the identity of `fetchPage` (e.g. new filters) restarts the list from page 1. */
  fetchPage: (page: number, pageSize: number) => Promise<PagedResult<T>>
  keyOf: (item: T) => string
  pageSize?: number
  /** When false nothing is loaded until it becomes true (or `refresh` is called). */
  enabled?: boolean
}

function hasNextPage<T>(result: PagedResult<T>, pageSize: number): boolean {
  const total = result.totalCount ?? result.total
  if (typeof total === 'number') {
    return result.page * (result.pageSize || pageSize) < total
  }
  return result.items.length >= pageSize
}

/**
 * Infinite scroll over an offset-paged (`page` / `pageSize`) endpoint.
 * Late answers from an outdated query are dropped, and rows that shift between
 * pages while scrolling are de-duplicated by key.
 */
export function usePagedList<T>({ fetchPage, keyOf, pageSize = 20, enabled = true }: UsePagedListOptions<T>) {
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(enabled)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** False until the first load has answered (success or failure); use it to show a skeleton. */
  const [settled, setSettled] = useState(false)

  const generation = useRef(0)
  const nextPage = useRef(1)
  const busyMore = useRef(false)
  const keyOfRef = useRef(keyOf)
  keyOfRef.current = keyOf

  const loadFirst = useCallback(
    async (mode: 'initial' | 'refresh') => {
      const gen = ++generation.current
      busyMore.current = false
      setLoadingMore(false)
      if (mode === 'refresh') setRefreshing(true)
      else setLoading(true)
      setError(null)
      try {
        const result = await fetchPage(1, pageSize)
        if (gen !== generation.current) return
        setItems(result.items)
        setHasMore(hasNextPage(result, pageSize))
        nextPage.current = 2
      } catch (e) {
        if (gen !== generation.current) return
        setError(e instanceof Error ? e.message : 'Failed to load.')
        if (mode === 'initial') {
          setItems([])
          setHasMore(false)
        }
      } finally {
        if (gen === generation.current) {
          setLoading(false)
          setRefreshing(false)
          setSettled(true)
        }
      }
    },
    [fetchPage, pageSize],
  )

  const refresh = useCallback(() => loadFirst('refresh'), [loadFirst])
  const reload = useCallback(() => loadFirst('initial'), [loadFirst])

  const loadMore = useCallback(async () => {
    if (!hasMore || busyMore.current || loading || refreshing) return
    const gen = generation.current
    busyMore.current = true
    setLoadingMore(true)
    try {
      const result = await fetchPage(nextPage.current, pageSize)
      if (gen !== generation.current) return
      setItems((prev) => {
        const seen = new Set(prev.map((item) => keyOfRef.current(item)))
        return [...prev, ...result.items.filter((item) => !seen.has(keyOfRef.current(item)))]
      })
      setHasMore(hasNextPage(result, pageSize))
      nextPage.current += 1
    } catch (e) {
      if (gen !== generation.current) return
      setError(e instanceof Error ? e.message : 'Failed to load more.')
    } finally {
      if (gen === generation.current) {
        busyMore.current = false
        setLoadingMore(false)
      }
    }
  }, [fetchPage, hasMore, loading, pageSize, refreshing])

  useEffect(() => {
    if (!enabled) return
    void loadFirst('initial')
  }, [enabled, loadFirst])

  return { items, setItems, settled, loading, refreshing, loadingMore, hasMore, error, refresh, reload, loadMore }
}
