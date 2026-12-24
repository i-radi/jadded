export type ConsentChoice = "granted" | "denied";

export const CONSENT_STORAGE_KEY = "jadded_consent";
export const CONSENT_TTL_MS = 180 * 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
/** Used when storage is blocked: the choice then lasts for this page only. */
let fallback: string | null = null;
let choicesOpen = false;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? fallback;
  } catch {
    return fallback;
  }
}

/** The stored choice, or null when there is none or it is older than 180 days. */
export function readConsent(): ConsentChoice | null {
  try {
    const stored = JSON.parse(readRaw() ?? "null") as {
      choice?: unknown;
      at?: unknown;
    } | null;
    if (!stored || typeof stored.at !== "number") return null;
    if (Date.now() - stored.at >= CONSENT_TTL_MS) return null;
    return stored.choice === "granted" || stored.choice === "denied"
      ? stored.choice
      : null;
  } catch {
    return null;
  }
}

function emit() {
  listeners.forEach((listener) => listener());
}

export function saveConsent(choice: ConsentChoice): void {
  const value = JSON.stringify({ choice, at: Date.now() });
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, value);
    fallback = null;
  } catch {
    fallback = value;
  }
  choicesOpen = false;
  emit();
}

/** Re-renders on a choice made here or in another tab. */
export function subscribeConsent(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The footer "privacy choices" link: shows the banner again. */
export function openPrivacyChoices(): void {
  choicesOpen = true;
  emit();
}

export function arePrivacyChoicesOpen(): boolean {
  return choicesOpen;
}

export function resetConsentState(): void {
  fallback = null;
  choicesOpen = false;
}
