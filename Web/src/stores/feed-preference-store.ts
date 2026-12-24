import { create } from "zustand";
import { persist } from "zustand/middleware";

interface FeedPreferenceState {
  /** `null` = the visitor has never chosen, so the server default applies. */
  individualsOnly: boolean | null;
  setIndividualsOnly: (value: boolean) => void;
}

/** Remembers the buyer's explicit "individuals only" choice on this device. */
export const useFeedPreferenceStore = create<FeedPreferenceState>()(
  persist(
    (set) => ({
      individualsOnly: null,
      setIndividualsOnly: (individualsOnly) => set({ individualsOnly }),
    }),
    { name: "jadded-feed-preferences" }
  )
);
