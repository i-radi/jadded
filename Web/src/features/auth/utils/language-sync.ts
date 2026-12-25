import type { QueryClient } from "@tanstack/react-query";
import { authApi, authKeys } from "@/features/auth/api/auth-api";
import { env } from "@/config/env";
import {
  LANG_PARAM,
  getDocumentLang,
  readLangCookie,
  switchLanguage,
  writeLangCookie,
} from "@/lib/i18n/lang";
import { useUiStore } from "@/stores/ui-store";
import type { AuthUser, PreferredLanguage } from "@/types/common";

/** Cookies can be blocked; reloading then would loop. */
function canStore(language: PreferredLanguage): boolean {
  writeLangCookie(language);
  return readLangCookie() === language;
}

/**
 * Keeps this browser's language and the signed-in account's `preferredLanguage`
 * together: an explicit browser choice is saved to the account, otherwise the
 * account's language is adopted. Watches the cached current user (it never
 * fetches it) and the UI store. Returns the unsubscribe function.
 */
export function startLanguageSync(queryClient: QueryClient): () => void {
  if (env.NEXT_PUBLIC_DEMO_MODE) return () => {};

  const meKey = authKeys.me();
  // The last value sent for this session, so a failure or a stale cached user
  // never sends the same value twice.
  let sent: { userId: string; language: PreferredLanguage } | null = null;
  // Saves run one after another so the last choice is the one that sticks.
  let queue: Promise<void> = Promise.resolve();

  const save = async (userId: string, language: PreferredLanguage) => {
    try {
      await authApi.updateLanguage(language);
    } catch {
      return; // Silent: the next session load tries again.
    }
    queryClient.setQueryData<AuthUser | null>(meKey, (current) =>
      current?.id === userId
        ? { ...current, preferredLanguage: language }
        : current
    );
  };

  const evaluate = () => {
    const user = queryClient.getQueryData<AuthUser | null>(meKey);
    if (!user) {
      sent = null;
      return;
    }
    if (!user.preferredLanguage) return;

    const language: PreferredLanguage = readLangCookie() ?? getDocumentLang();

    if (!useUiStore.getState().languageChosen) {
      // Adopting is not a visitor choice. A `?lang=` link is left as it is.
      if (
        language !== user.preferredLanguage &&
        !new URLSearchParams(window.location.search).has(LANG_PARAM)
      ) {
        if (canStore(user.preferredLanguage)) {
          switchLanguage(user.preferredLanguage);
        }
      }
      return;
    }

    const expected =
      sent?.userId === user.id ? sent.language : user.preferredLanguage;
    if (language === expected) return;

    sent = { userId: user.id, language };
    queue = queue.then(() => save(user.id, language));
  };

  const unsubscribeCache = queryClient.getQueryCache().subscribe((event) => {
    const [scope, name] = event.query.queryKey;
    if (scope === meKey[0] && name === meKey[1]) evaluate();
  });
  const unsubscribeStore = useUiStore.subscribe(evaluate);
  evaluate();

  return () => {
    unsubscribeCache();
    unsubscribeStore();
  };
}
