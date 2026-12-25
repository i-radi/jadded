import aboutAr from "@/content/legal/about.ar";
import aboutEn from "@/content/legal/about.en";
import contactAr from "@/content/legal/contact.ar";
import contactEn from "@/content/legal/contact.en";
import deleteAccountAr from "@/content/legal/delete-account.ar";
import deleteAccountEn from "@/content/legal/delete-account.en";
import faqAr from "@/content/legal/faq.ar";
import faqEn from "@/content/legal/faq.en";
import privacyAr from "@/content/legal/privacy.ar";
import privacyEn from "@/content/legal/privacy.en";
import prohibitedAr from "@/content/legal/prohibited-items.ar";
import prohibitedEn from "@/content/legal/prohibited-items.en";
import safetyAr from "@/content/legal/safety.ar";
import safetyEn from "@/content/legal/safety.en";
import termsAr from "@/content/legal/terms.ar";
import termsEn from "@/content/legal/terms.en";
import type { LegalDocument } from "@/content/legal/types";
import type { WebLang } from "@/lib/i18n/lang";

export const LEGAL_PAGES = [
  "terms",
  "privacy",
  "safety",
  "prohibited-items",
  "contact",
  "about",
  "faq",
  "delete-account",
] as const;

export type LegalPageSlug = (typeof LEGAL_PAGES)[number];

export const LEGAL_DOCUMENTS: Record<
  LegalPageSlug,
  Record<WebLang, LegalDocument>
> = {
  terms: { ar: termsAr, en: termsEn },
  privacy: { ar: privacyAr, en: privacyEn },
  safety: { ar: safetyAr, en: safetyEn },
  "prohibited-items": { ar: prohibitedAr, en: prohibitedEn },
  contact: { ar: contactAr, en: contactEn },
  about: { ar: aboutAr, en: aboutEn },
  faq: { ar: faqAr, en: faqEn },
  "delete-account": { ar: deleteAccountAr, en: deleteAccountEn },
};
