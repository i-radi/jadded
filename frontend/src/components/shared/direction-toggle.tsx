"use client";

import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/stores/ui-store";

export function DirectionToggle() {
  const dir = useUiStore((state) => state.dir);
  const toggleDir = useUiStore((state) => state.toggleDir);

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggleDir}
      aria-label={`Switch layout direction to ${dir === "ltr" ? "RTL" : "LTR"}`}
      title="Toggle LTR / RTL direction"
    >
      <Languages className="size-4" />
      <span>{dir === "ltr" ? "RTL" : "LTR"}</span>
    </Button>
  );
}
