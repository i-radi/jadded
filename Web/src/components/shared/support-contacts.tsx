import { env } from "@/config/env";
import { createTranslator } from "@/lib/i18n";
import type { WebLang } from "@/lib/i18n/lang";

const LINK =
  "inline-flex min-h-11 items-center font-medium break-all text-primary underline";

/** Support channels from the environment; a channel that is unset is hidden. */
export function SupportContacts({ lang }: { lang: WebLang }) {
  const t = createTranslator(lang);
  const email = env.NEXT_PUBLIC_SUPPORT_EMAIL;
  const whatsapp = env.NEXT_PUBLIC_SUPPORT_WHATSAPP;
  const digits = whatsapp?.replace(/\D/g, "");

  return (
    <section id="support" className="space-y-1">
      <h2 className="text-base font-semibold text-foreground">
        {t("legal.supportHeading")}
      </h2>
      {email ? (
        <p>
          {t("legal.supportEmail")}:{" "}
          <a href={`mailto:${email}`} className={LINK} dir="ltr">
            {email}
          </a>
        </p>
      ) : null}
      {digits ? (
        <p>
          {t("legal.supportWhatsApp")}:{" "}
          <a
            href={`https://wa.me/${digits}`}
            className={LINK}
            dir="ltr"
            rel="noopener noreferrer"
            target="_blank"
          >
            {whatsapp}
          </a>
        </p>
      ) : null}
      {!email && !digits ? <p>{t("legal.supportPending")}</p> : null}
    </section>
  );
}
