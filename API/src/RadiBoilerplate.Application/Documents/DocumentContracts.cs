namespace RadiBoilerplate.Application.Documents;

public sealed record ExcelSheetData(
    string Name,
    IReadOnlyList<string> Headers,
    IReadOnlyList<IReadOnlyList<object?>> Rows);

public interface IExcelExporter
{
    byte[] Export(IReadOnlyList<ExcelSheetData> sheets);
}

public sealed record ExcelImportResult(
    IReadOnlyList<string> Headers,
    IReadOnlyList<IReadOnlyDictionary<string, string?>> Rows);

public interface IExcelImporter
{
    ExcelImportResult Import(Stream xlsxStream, string? sheetName = null);
}

public sealed record PdfTableDocument(
    string Title,
    string? Subtitle,
    bool IsRtl,
    IReadOnlyList<string> Headers,
    IReadOnlyList<IReadOnlyList<string>> Rows,
    string? FooterNote = null);

public interface IPdfDocumentRenderer
{
    byte[] RenderTableReport(PdfTableDocument document);
}
