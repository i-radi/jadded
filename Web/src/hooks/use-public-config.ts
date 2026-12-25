"use client";

import { useQuery } from "@tanstack/react-query";
import {
  FALLBACK_PUBLIC_CONFIG,
  fetchPublicConfig,
  publicConfigQueryKey,
} from "@/lib/config/public-config";

/** Public feature flags. Paid plans read as disabled while loading or on failure. */
export function usePublicConfig() {
  const query = useQuery({
    queryKey: publicConfigQueryKey,
    queryFn: fetchPublicConfig,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const config = query.data ?? FALLBACK_PUBLIC_CONFIG;

  return {
    config,
    paidPlansEnabled: config.paidPlansEnabled,
    isLoading: query.isLoading,
  };
}
