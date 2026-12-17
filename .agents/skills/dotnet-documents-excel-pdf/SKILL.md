---
name: dotnet-documents-excel-pdf
description: Export/Import Excel workbooks (ClosedXML), render Arabic RTL PDFs (QuestPDF), and store files in Cloudflare R2 (primary) or AWS S3/Local in RadiBoilerplate API/.
---

# Documents (Excel & Arabic PDF) + Cloud Storage (`API/`)

## 1. Excel Import & Export (`ClosedXmlExcelService`)
- Inject `IExcelExporter` to generate multi-sheet `.xlsx` workbooks (`ExcelSheetData`) with bold headers, typed numeric/boolean cells, UTC timestamps, and auto-fitted columns.
- Inject `IExcelImporter` to parse uploaded `.xlsx` streams into header + row dictionaries.

## 2. Arabic RTL & English PDF (`QuestPdfDocumentRenderer`)
- Inject `IPdfDocumentRenderer` (`RenderTableReport(PdfTableDocument)`).
- `NotoSansArabic-Regular.ttf` and `NotoSansArabic-Bold.ttf` are embedded directly as assembly resources (`EmbeddedArabicFonts`) so Arabic RTL PDFs render identically on Linux Cloud Run containers without OS font dependencies.

## 3. Object Storage (`IFileStorage` & `IPendingUploads`)
Switch via `FileStorage:Provider`:
- `r2` **(Primary Cloud Default):** `R2FileStorage` connects to **Cloudflare R2** (`https://{AccountId}.r2.cloudflarestorage.com`) with `$0` egress fees and presigned PUT/GET URLs (`DisablePayloadSigning = true`).
- `local` **(Dev/Test Default):** `LocalFileStorage` with path-traversal protection.
- `s3` **(Optional AWS S3 Standby):** `S3FileStorage` kept ready if AWS S3 is ever needed.
