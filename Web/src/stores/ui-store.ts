import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Direction = "ltr" | "rtl";
export type ThemeMode = "light" | "dark";

interface UiState {
  dir: Direction;
  /** `true` once the visitor picked a language; `false` while `dir` is a default. */
  languageChosen: boolean;
  theme: ThemeMode;
  sidebarOpen: boolean;
  /** Applies the account's stored language without counting as a visitor choice. */
  adoptDir: (dir: Direction) => void;
  setDir: (dir: Direction) => void;
  toggleDir: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
}

/**
 * Global client-only UI store (Zustand).
 * RULE: Never store server/API entities here — use TanStack Query for server state.
 */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      dir: "rtl",
      languageChosen: false,
      theme: "light",
      sidebarOpen: true,
      adoptDir: (dir) => set({ dir }),
      setDir: (dir) => set({ dir, languageChosen: true }),
      toggleDir: () =>
        set((state) => ({
          dir: state.dir === "ltr" ? "rtl" : "ltr",
          languageChosen: true,
        })),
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
        dir: state.dir,
        languageChosen: state.languageChosen,
        theme: state.theme,
      }),
      version: 1,
      // Version 0 had no `languageChosen`. Only "ltr" differs from the default,
      // so it is the only stored value known to be a visitor choice.
      migrate: (persisted, version) => {
        const state = persisted as Pick<
          UiState,
          "dir" | "theme" | "languageChosen"
        >;
        return version < 1
          ? { ...state, languageChosen: state.dir === "ltr" }
          : state;
      },
    }
  )
);
