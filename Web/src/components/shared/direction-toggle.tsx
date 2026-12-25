"use client";

import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { switchLanguage } from "@/lib/i18n/lang";
import { useUiStore } from "@/stores/ui-store";

export function DirectionToggle() {
  const markLanguageChosen = useUiStore((state) => state.markLanguageChosen);
  const { lang, t } = useI18n();

  return (
    <Button
      variant="outline"
      size="sm"
      className="max-lg:min-h-11"
      onClick={() => {
        // Cookie first, so the account sync reads the new value.
        switchLanguage(lang === "ar" ? "en" : "ar");
        markLanguageChosen();
      }}
    >
      <Languages className="size-4 text-primary" />
      <span>{t("nav.switchLang")}</span>
    </Button>
  );
}
