import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SupportContacts } from "@/components/shared/support-contacts";
import { LEGAL_DOCUMENTS, type LegalPageSlug } from "@/content/legal";
import {
  LEGAL_IS_DRAFT,
  LEGAL_LAST_UPDATED,
  LEGAL_VERSION,
} from "@/content/legal/meta";
import { createTranslator } from "@/lib/i18n";
import { formatDate } from "@/lib/i18n/format";
import type { WebLang } from "@/lib/i18n/lang";
import { getPageLang } from "@/lib/i18n/server";

const WITH_CONTACTS: LegalPageSlug[] = ["contact", "delete-account", "privacy"];

/** One template for the eight legal and information pages (R54). */
export function LegalArticle({
  slug,
  lang,
  children,
}: {
  slug: LegalPageSlug;
  lang: WebLang;
  children?: ReactNode;
}) {
  const document = LEGAL_DOCUMENTS[slug][lang];
  const t = createTranslator(lang);

  return (
    <article className="container mx-auto max-w-3xl space-y-6 px-4 py-10">
      {LEGAL_IS_DRAFT ? (
        <Alert variant="warning">
          <AlertDescription>{t("legal.draftNotice")}</AlertDescription>
        </Alert>
      ) : null}
      <Card>
        <CardHeader>
          <h1 className="text-2xl font-semibold tracking-tight">
            {document.title}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t("legal.lastUpdated")}: {formatDate(LEGAL_LAST_UPDATED, lang, {
              dateStyle: "long",
            })}{" "}
            · {t("legal.version")} <span dir="ltr">{LEGAL_VERSION}</span>
          </p>
        </CardHeader>
        <CardContent className="space-y-6 text-sm leading-7 break-words text-muted-foreground">
          <p>{document.intro}</p>
          {document.sections.map((section) => (
            <section key={section.id} id={section.id} className="space-y-2">
              <h2 className="text-base font-semibold text-foreground">
                {section.heading}
              </h2>
              {section.bullets ? (
                <ul className="list-disc space-y-1 ps-5">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              ) : null}
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
          {WITH_CONTACTS.includes(slug) ? <SupportContacts lang={lang} /> : null}
          {children}
        </CardContent>
      </Card>
    </article>
  );
}

export function legalMetadata(slug: LegalPageSlug) {
  return async (): Promise<Metadata> => {
    const lang = await getPageLang();
    const { title, intro } = LEGAL_DOCUMENTS[slug][lang];
    return {
      title,
      description: intro,
      openGraph: {
        type: "website",
        title,
        description: intro,
        siteName: createTranslator(lang)("brand.arabicName"),
        locale: lang === "ar" ? "ar_EG" : "en_GB",
      },
    };
  };
}

/** A whole page for `slug` in the language of the route. */
export function legalPage(slug: LegalPageSlug) {
  return async function LegalPage() {
    return <LegalArticle slug={slug} lang={await getPageLang()} />;
  };
}
