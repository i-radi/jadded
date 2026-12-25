"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { startLanguageSync } from "@/features/auth/utils/language-sync";

/** Renders nothing; mounted once inside the query provider. */
export function LanguageSync() {
  const queryClient = useQueryClient();

  useEffect(() => startLanguageSync(queryClient), [queryClient]);

  return null;
}
