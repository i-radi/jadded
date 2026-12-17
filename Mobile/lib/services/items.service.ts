import { apiFetch, callApi } from '@/lib/api/http'
import type { KeysetPage } from '@/lib/types/api.types'
import { createIdempotencyKey } from '@/lib/utils/idempotency'

export interface ItemSummary {
  id: string
  code: string
  name: string
  description: string | null
  status: 'active' | 'archived'
  createdAt: string
  updatedAt: string
}

export interface CreateItemPayload {
  code: string
  name: string
  description?: string | null
}

export interface UpdateItemPayload {
  name: string
  description?: string | null
  status: 'active' | 'archived'
}

export async function listItems(params: {
  search?: string
  status?: string
  limit?: number
  cursor?: string | null
} = {}): Promise<KeysetPage<ItemSummary>> {
  let nextCursor: string | null = null
  const res = await apiFetch<ItemSummary[]>('/api/items', {
    query: {
      search: params.search,
      status: params.status,
      limit: params.limit ?? 20,
      cursor: params.cursor ?? undefined,
    },
    onHeaders: (headers) => {
      nextCursor = headers.get('X-Next-Cursor') ?? headers.get('x-next-cursor')
    },
  })

  if (!res.success) {
    throw new Error(res.error.message)
  }

  return { items: res.data, nextCursor }
}

export async function createItem(payload: CreateItemPayload): Promise<ItemSummary> {
  return callApi<ItemSummary>('/api/items', {
    method: 'POST',
    body: payload,
    headers: { 'X-Idempotency-Key': createIdempotencyKey() },
  })
}

export async function updateItem(id: string, payload: UpdateItemPayload): Promise<ItemSummary> {
  return callApi<ItemSummary>(`/api/items/${id}`, {
    method: 'PUT',
    body: payload,
  })
}

export async function deleteItem(id: string): Promise<void> {
  await callApi(`/api/items/${id}`, { method: 'DELETE' })
}
