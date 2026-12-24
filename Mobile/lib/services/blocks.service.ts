import { callApi } from '@/lib/api/http'
import type { PagedResult } from '@/lib/types/api.types'

export interface BlockedUser {
  userId: string
  displayName: string
  avatarUrl: string | null
  blockedAt: string
}

/** Idempotent. */
export async function blockUser(userId: string): Promise<void> {
  await callApi('/api/blocks', { method: 'POST', body: { userId } })
}

/** Idempotent; the API answers 204. */
export async function unblockUser(userId: string): Promise<void> {
  await callApi(`/api/blocks/${userId}`, { method: 'DELETE' })
}

/** Newest first. */
export async function listBlockedUsers(params: { page: number; pageSize: number }): Promise<PagedResult<BlockedUser>> {
  return callApi<PagedResult<BlockedUser>>('/api/blocks', {
    query: { page: params.page, pageSize: params.pageSize },
  })
}
