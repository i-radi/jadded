import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Direction = "ltr" | "rtl";
export type ThemeMode = "light" | "dark";

interface UiState {
  dir: Direction;
  theme: ThemeMode;
  sidebarOpen: boolean;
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
      theme: "light",
      sidebarOpen: true,
      setDir: (dir) => set({ dir }),
      toggleDir: () =>
        set((state) => ({ dir: state.dir === "ltr" ? "rtl" : "ltr" })),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({ theme: state.theme === "light" ? "dark" : "light" })),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      toggleSidebar: () =>
        set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    }),
    {
      name: "jadded-ui-preferences",
      partialize: (state) => ({ dir: state.dir, theme: state.theme }),
    }
  )
);
