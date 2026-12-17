using QuestPDF.Drawing;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using RadiBoilerplate.Application.Documents;

namespace RadiBoilerplate.Infrastructure.Documents;

internal static class EmbeddedArabicFonts
{
    public const string Family = "Noto Sans Arabic";

    private static readonly string[] ResourceNames =
    [
        "RadiBoilerplate.Documents.Fonts.NotoSansArabic-Regular.ttf",
        "RadiBoilerplate.Documents.Fonts.NotoSansArabic-Bold.ttf",
    ];

    private static readonly Lazy<bool> Registered = new(Register, LazyThreadSafetyMode.ExecutionAndPublication);

    public static void EnsureRegistered() => _ = Registered.Value;

    private static bool Register()
    {
        QuestPDF.Settings.License = LicenseType.Community;
        var assembly = typeof(EmbeddedArabicFonts).Assembly;
        foreach (var name in ResourceNames)
        {
            using var stream = assembly.GetManifestResourceStream(name)
                ?? throw new InvalidOperationException($"Embedded font '{name}' is missing from {assembly.GetName().Name}.");
            FontManager.RegisterFontFromStream(stream);
        }

        return true;
    }
}

public sealed class QuestPdfDocumentRenderer : IPdfDocumentRenderer
{
    public byte[] RenderTableReport(PdfTableDocument document)
    {
        ArgumentNullException.ThrowIfNull(document);
        EmbeddedArabicFonts.EnsureRegistered();

        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(28);
                page.DefaultTextStyle(x => x.FontFamily(EmbeddedArabicFonts.Family).FontSize(10).FontColor(Colors.Grey.Darken4));

                if (document.IsRtl)
                {
                    page.ContentFromRightToLeft();
                }

                page.Header().Column(col =>
                {
                    col.Item().Text(document.Title).Bold().FontSize(16);
                    if (!string.IsNullOrWhiteSpace(document.Subtitle))
                    {
                        col.Item().PaddingTop(4).Text(document.Subtitle).FontSize(10).FontColor(Colors.Grey.Darken1);
                    }
                    col.Item().PaddingTop(8).LineHorizontal(1).LineColor(Colors.Grey.Lighten2);
                });

                page.Content().PaddingVertical(12).Table(table =>
                {
                    var columnCount = Math.Max(1, document.Headers.Count);
                    table.ColumnsDefinition(cols =>
                    {
                        for (var i = 0; i < columnCount; i++)
                        {
                            cols.RelativeColumn();
                        }
                    });

                    table.Header(header =>
                    {
                        foreach (var heading in document.Headers)
                        {
                            header.Cell()
                                .Background(Colors.Grey.Lighten3)
                                .BorderBottom(1)
                                .BorderColor(Colors.Grey.Lighten1)
                                .Padding(6)
                                .Text(heading)
                                .Bold();
                        }
                    });

                    foreach (var row in document.Rows)
                    {
                        for (var i = 0; i < columnCount; i++)
                        {
                            var cellText = i < row.Count ? row[i] : string.Empty;
                            table.Cell()
                                .BorderBottom(0.5f)
                                .BorderColor(Colors.Grey.Lighten3)
                                .Padding(6)
                                .Text(cellText);
                        }
                    }
                });

                page.Footer().Row(row =>
                {
                    if (!string.IsNullOrWhiteSpace(document.FooterNote))
                    {
                        row.RelativeItem().Text(document.FooterNote).FontSize(8).FontColor(Colors.Grey.Darken1);
                    }

                    row.ConstantItem(80).AlignRight().Text(text =>
                    {
                        text.Span("Page ").FontSize(8);
                        text.CurrentPageNumber().FontSize(8);
                        text.Span(" / ").FontSize(8);
                        text.TotalPages().FontSize(8);
                    });
                });
            });
        }).GeneratePdf();
    }
}
