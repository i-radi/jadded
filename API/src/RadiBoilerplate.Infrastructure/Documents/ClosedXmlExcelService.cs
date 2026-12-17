using System.Globalization;
using ClosedXML.Excel;
using RadiBoilerplate.Application.Documents;

namespace RadiBoilerplate.Infrastructure.Documents;

public sealed class ClosedXmlExcelService : IExcelExporter, IExcelImporter
{
    public byte[] Export(IReadOnlyList<ExcelSheetData> sheets)
    {
        ArgumentNullException.ThrowIfNull(sheets);
        using var workbook = new XLWorkbook();

        foreach (var sheet in sheets)
        {
            var worksheet = workbook.AddWorksheet(SanitizeSheetName(sheet.Name));
            for (var c = 0; c < sheet.Headers.Count; c++)
            {
                worksheet.Cell(1, c + 1).Value = sheet.Headers[c];
            }

            worksheet.Row(1).Style.Font.Bold = true;

            for (var r = 0; r < sheet.Rows.Count; r++)
            {
                var row = sheet.Rows[r];
                for (var c = 0; c < row.Count; c++)
                {
                    worksheet.Cell(r + 2, c + 1).Value = ToCellValue(row[c]);
                }
            }

            worksheet.Columns().AdjustToContents();
        }

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return stream.ToArray();
    }

    public ExcelImportResult Import(Stream xlsxStream, string? sheetName = null)
    {
        ArgumentNullException.ThrowIfNull(xlsxStream);
        using var workbook = new XLWorkbook(xlsxStream);
        var worksheet = string.IsNullOrWhiteSpace(sheetName)
            ? workbook.Worksheets.First()
            : workbook.Worksheet(sheetName);

        var usedRange = worksheet.RangeUsed();
        if (usedRange is null)
        {
            return new ExcelImportResult([], []);
        }

        var firstRow = usedRange.FirstRow();
        var columnCount = usedRange.ColumnCount();
        var headers = new List<string>(columnCount);
        for (var c = 1; c <= columnCount; c++)
        {
            var header = firstRow.Cell(c).GetString().Trim();
            headers.Add(string.IsNullOrEmpty(header) ? $"Column{c}" : header);
        }

        var rows = new List<IReadOnlyDictionary<string, string?>>();
        foreach (var dataRow in usedRange.RowsUsed().Skip(1))
        {
            var dict = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);
            var hasAnyValue = false;
            for (var c = 1; c <= columnCount; c++)
            {
                var cell = dataRow.Cell(c);
                var val = cell.IsEmpty() ? null : cell.GetFormattedString().Trim();
                if (!string.IsNullOrEmpty(val))
                {
                    hasAnyValue = true;
                }

                dict[headers[c - 1]] = val;
            }

            if (hasAnyValue)
            {
                rows.Add(dict);
            }
        }

        return new ExcelImportResult(headers, rows);
    }

    private static string SanitizeSheetName(string name)
    {
        var cleaned = string.IsNullOrWhiteSpace(name) ? "Sheet1" : name.Trim();
        return cleaned.Length > 31 ? cleaned[..31] : cleaned;
    }

    private static XLCellValue ToCellValue(object? value) => value switch
    {
        null => Blank.Value,
        decimal d => d,
        double db => db,
        int i => i,
        long l => l,
        bool b => b,
        DateTime dt => dt.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
        DateTimeOffset dto => dto.UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
        _ => Convert.ToString(value, CultureInfo.InvariantCulture) ?? string.Empty,
    };
}
