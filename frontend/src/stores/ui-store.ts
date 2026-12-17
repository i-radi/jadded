import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Direction = "ltr" | "rtl";

interface UiState {
  dir: Direction;
  sidebarOpen: boolean;
  setDir: (dir: Direction) => void;
  toggleDir: () => void;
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
      dir: "ltr",
      sidebarOpen: true,
      setDir: (dir) => set({ dir }),
      toggleDir: () =>
        set((state) => ({ dir: state.dir === "ltr" ? "rtl" : "ltr" })),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      toggleSidebar: () =>
        set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    }),
    {
      name: "app-ui-preferences",
      partialize: (state) => ({ dir: state.dir }),
    }
  )
);
