/**
 * Shared facts of the legal pages (STORY-058). The text is a plain-language
 * draft: nothing here may claim that a lawyer reviewed it.
 */

/** Must equal the API's `LegalDocuments.CurrentVersion`. Bump only for material changes. */
export const LEGAL_VERSION = "2026-12-25";
/** `yyyy-MM-dd`, shown on every page. */
export const LEGAL_LAST_UPDATED = "2026-12-25";
/** Shows the "pending owner and legal review" banner. Set `false` before store submission. */
export const LEGAL_IS_DRAFT: boolean = true;

/**
 * OWNER INPUT. Fill these before store submission; while `null` the pages show a
 * clearly marked placeholder.
 */
export const LEGAL_ENTITY: { name: string | null; address: string | null } = {
  name: null,
  address: null,
};
/** OWNER INPUT: the email provider configured in production (Resend or SMTP). */
export const EMAIL_PROVIDER: string | null = null;
