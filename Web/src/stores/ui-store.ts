import { create } from "zustand";
import { persist } from "zustand/middleware";
import { pageActions, readLangCookie, writeLangCookie } from "@/lib/i18n/lang";

export type ThemeMode = "light" | "dark";

interface UiState {
  /** `true` once the visitor picked a language (the cookie holds which one). */
  languageChosen: boolean;
  theme: ThemeMode;
  sidebarOpen: boolean;
  markLanguageChosen: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
}

type PersistedUiState = Pick<UiState, "theme" | "languageChosen">;

/**
 * Global client-only UI store (Zustand).
 * RULE: Never store server/API entities here — use TanStack Query for server state.
 */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      languageChosen: false,
      theme: "light",
      sidebarOpen: true,
      markLanguageChosen: () => set({ languageChosen: true }),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({ theme: state.theme === "light" ? "dark" : "light" })),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      toggleSidebar: () =>
        set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    }),
    {
      name: "jadded-ui-preferences",
      partialize: (state) => ({
        languageChosen: state.languageChosen,
        theme: state.theme,
      }),
      version: 2,
      // Versions 0 and 1 kept the language here as `dir`; it is now a cookie.
      // Version 0 had no `languageChosen`, and only "ltr" differs from the
      // default, so it is the only stored value known to be a visitor choice.
      migrate: (persisted, version) => {
        const { dir, ...state } = persisted as PersistedUiState & {
          dir?: "ltr" | "rtl";
        };
        if (version >= 2) return state;

        const languageChosen =
          version < 1 ? dir === "ltr" : state.languageChosen;
        if (
          dir === "ltr" &&
          languageChosen &&
          typeof window !== "undefined" &&
          !readLangCookie()
        ) {
          writeLangCookie("en");
          pageActions.reload();
        }
        return { ...state, languageChosen };
      },
    }
  )
);
