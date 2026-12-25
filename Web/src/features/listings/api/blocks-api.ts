import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import type { BlockedUser, PagedResult } from "@/features/listings/types";

export const BLOCKED_PAGE_SIZE = 20;

/** Demo mode keeps blocks for the lifetime of the tab. */
export const demoBlocks = new Map<string, BlockedUser>();

export const blocksApi = {
  block: async (userId: string, displayName: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoBlocks.set(userId, {
        userId,
        displayName,
        avatarUrl: null,
        blockedAt: new Date().toISOString(),
      });
      return;
    }
    await apiClient.post<unknown>("/blocks", { userId });
  },

  unblock: async (userId: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoBlocks.delete(userId);
      return;
    }
    await apiClient.delete<void>(`/blocks/${encodeURIComponent(userId)}`);
  },

  list: async (page: number): Promise<PagedResult<BlockedUser>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const all = [...demoBlocks.values()];
      return {
        items: all.slice(
          (page - 1) * BLOCKED_PAGE_SIZE,
          page * BLOCKED_PAGE_SIZE
        ),
        page,
        pageSize: BLOCKED_PAGE_SIZE,
        totalCount: all.length,
      };
    }
    return apiClient.get<PagedResult<BlockedUser>>("/blocks", {
      query: { page, pageSize: BLOCKED_PAGE_SIZE },
    });
  },
};
