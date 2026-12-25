import { parseProblemDetails } from "@/lib/errors/problem-details";
import { AppError } from "@/lib/errors/app-error";
import { getDocumentLang } from "@/lib/i18n/lang";

export type ExportQuery = Record<string, string | number | undefined>;

const PAGING_KEYS = new Set(["page", "pageSize"]);

/** The list's own query minus paging: an export has to match what the table filters. */
export function buildExportUrl(path: string, query: ExportQuery = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (PAGING_KEYS.has(key) || value === undefined || value === "") continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return `/api/proxy${path}${qs ? `?${qs}` : ""}`;
}

export function filenameFromDisposition(header: string | null): string | null {
  const match = /filename="?([^";]+)"?/i.exec(header ?? "");
  return match?.[1]?.trim() || null;
}

/** Fetches the file through the BFF and hands the untouched bytes (BOM included) to the browser. */
export async function downloadCsv(
  path: string,
  query: ExportQuery,
  fallbackName: string
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(buildExportUrl(path, query), {
      headers: {
        Accept: "text/csv, application/problem+json",
        "Accept-Language": getDocumentLang(),
      },
      signal: AbortSignal.timeout(60_000),
    });
  } catch (cause) {
    throw new AppError({
      message: "Unable to reach the server.",
      code: "NETWORK_ERROR",
      status: 0,
      cause,
    });
  }

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => undefined);
    const retryAfter = Number(response.headers.get("retry-after"));
    throw parseProblemDetails(response.status, payload, undefined, {
      retryAfterSeconds: retryAfter > 0 ? Math.ceil(retryAfter) : undefined,
    });
  }

  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download =
    filenameFromDisposition(response.headers.get("content-disposition")) ??
    fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoking straight away can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
