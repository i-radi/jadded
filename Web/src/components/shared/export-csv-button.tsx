"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { downloadCsv, type ExportQuery } from "@/lib/api/csv-export";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";

interface ExportCsvButtonProps {
  /** API path of the export, e.g. `/admin/users/export`. */
  path: string;
  /** The paged request's query; paging keys are dropped. */
  query?: ExportQuery;
  /** Used only when the response names no file. */
  name: string;
}

export function ExportCsvButton({ path, query, name }: ExportCsvButtonProps) {
  const { lang, t } = useI18n();
  const [isPending, setPending] = useState(false);

  const handleExport = async () => {
    setPending(true);
    try {
      await downloadCsv(path, query ?? {}, `jadded-${name}.csv`);
    } catch (error) {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    } finally {
      setPending(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="min-h-11 sm:min-h-9"
      disabled={isPending}
      onClick={() => void handleExport()}
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Download className="size-4" />
      )}
      <span>{t("export.csv")}</span>
    </Button>
  );
}
