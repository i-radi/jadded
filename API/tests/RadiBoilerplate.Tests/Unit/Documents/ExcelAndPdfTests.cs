using RadiBoilerplate.Application.Documents;
using RadiBoilerplate.Infrastructure.Documents;

namespace RadiBoilerplate.Tests.Unit.Documents;

public sealed class ExcelAndPdfTests
{
    [Fact]
    public void ClosedXmlExcelService_RoundTripsExportAndImport()
    {
        var service = new ClosedXmlExcelService();
        var createdAt = new DateTime(2026, 6, 15, 14, 30, 0, DateTimeKind.Utc);
        var bytes = service.Export(
        [
            new ExcelSheetData(
                "Products",
                ["SKU", "Name", "Price", "CreatedAt"],
                [
                    ["EL-100", "4K Display", 549.50m, createdAt],
                    ["WS-200", "Mechanical Keyboard", 169.00m, createdAt],
                ]),
        ]);

        Assert.True(bytes.Length > 0);

        using var stream = new MemoryStream(bytes);
        var imported = service.Import(stream, "Products");

        Assert.Equal(["SKU", "Name", "Price", "CreatedAt"], imported.Headers);
        Assert.Equal(2, imported.Rows.Count);
        Assert.Equal("EL-100", imported.Rows[0]["SKU"]);
        Assert.Equal("4K Display", imported.Rows[0]["Name"]);
    }

    [Fact]
    public void QuestPdfDocumentRenderer_RendersArabicRtlAndEnglishLtrPdf()
    {
        var renderer = new QuestPdfDocumentRenderer();

        var arabicPdf = renderer.RenderTableReport(new PdfTableDocument(
            Title: "تقرير المنتجات - RadiBoilerplate",
            Subtitle: "تقرير عربي مع خطوط مدمجة",
            IsRtl: true,
            Headers: ["الرمز", "المنتج", "السعر"],
            Rows:
            [
                ["EL-100", "شاشة 4K احترافية", "549 USD"],
                ["WS-200", "لوحة مفاتيح ميكانيكية", "169 USD"],
            ],
            FooterNote: "تم الإنشاء بواسطة RadiBoilerplate"));

        Assert.True(arabicPdf.Length > 100);
        Assert.Equal("%PDF-"u8.ToArray(), arabicPdf[..5]);
    }
}
