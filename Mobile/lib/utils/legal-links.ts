import type { Language } from '@/lib/i18n/language'

export const LEGAL_PAGES = [
  'terms',
  'privacy',
  'safety',
  'prohibited-items',
  'contact',
  'about',
  'faq',
  'delete-account',
] as const

export type LegalPage = (typeof LEGAL_PAGES)[number]

/** The Web page in the app's language, or `null` when this build has no Web address. */
export function buildLegalUrl(page: LegalPage, lang: Language): string | null {
  const base = (process.env.EXPO_PUBLIC_WEB_URL ?? '').trim().replace(/\/+$/, '')
  return base ? `${base}/${page}?lang=${lang}` : null
}
