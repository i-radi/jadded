"use client";

import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { useUiStore } from "@/stores/ui-store";

export function DirectionToggle() {
  const dir = useUiStore((state) => state.dir);
  const toggleDir = useUiStore((state) => state.toggleDir);
  const { t } = useI18n();

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggleDir}
      aria-label={`Switch layout direction to ${dir === "ltr" ? "RTL" : "LTR"}`}
      title={t("nav.switchLang")}
    >
      <Languages className="size-4 text-primary" />
      <span>{t("nav.switchLang")}</span>
    </Button>
  );
}
