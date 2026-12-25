import { LegalArticle, legalMetadata } from "@/components/shared/legal-page";
import { DeleteAccountActions } from "@/features/auth/components/delete-account-actions";
import { getPageLang } from "@/lib/i18n/server";

export const generateMetadata = legalMetadata("delete-account");

/** Public (the app stores require it): no sign-in wall. */
export default async function DeleteAccountPage() {
  return (
    <LegalArticle slug="delete-account" lang={await getPageLang()}>
      <DeleteAccountActions />
    </LegalArticle>
  );
}
