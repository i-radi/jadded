import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeysetPage } from '@/lib/types/api.types'

export interface UseKeysetPaginationOptions<T> {
  fetchPage: (cursor: string | null, limit: number) => Promise<KeysetPage<T>>
  limit?: number
  autoLoad?: boolean
}

export function useKeysetPagination<T>({
  fetchPage,
  limit = 20,
  autoLoad = true,
}: UseKeysetPaginationOptions<T>) {
  const [items, setItems] = useState<T[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(autoLoad)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    setLoading(true)
    setError(null)
    try {
      const page = await fetchPage(null, limit)
      setItems(page.items)
      setCursor(page.nextCursor)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load items.')
    } finally {
      setLoading(false)
      inFlight.current = false
    }
  }, [fetchPage, limit])

  const loadMore = useCallback(async () => {
    if (!cursor || inFlight.current) return
    inFlight.current = true
    setLoadingMore(true)
    setError(null)
    try {
      const page = await fetchPage(cursor, limit)
      setItems((prev) => [...prev, ...page.items])
      setCursor(page.nextCursor)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load more items.')
    } finally {
      setLoadingMore(false)
      inFlight.current = false
    }
  }, [cursor, fetchPage, limit])

  useEffect(() => {
    if (autoLoad) {
      void refresh()
    }
  }, [autoLoad, refresh])

  return {
    items,
    loading,
    loadingMore,
    hasMore: cursor !== null,
    error,
    refresh,
    loadMore,
  }
}
