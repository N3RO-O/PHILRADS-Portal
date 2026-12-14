import { chartImage } from './chartImage';
import type { Report, ReportTable } from './types';

/** Width of the page's text area in pixels (A4 with 2 cm margins, at 96 per inch). */
const PAGE_W = 643;

/**
 * Downloads the report as a Word document (.docx): a title, the key figures, then each chart as a
 * picture with its numbers in a table underneath, so the figures can be edited in Word.
 * The Word library is loaded only when a report is downloaded.
 */
export async function downloadWord(report: Report) {
  const d = await import('docx');
  const { AlignmentType, BorderStyle, Document, HeadingLevel, ImageRun, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } = d;
  const line = { style: BorderStyle.SINGLE, size: 4, color: 'D0D5DB' };
  const borders = { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line };

  const table = (t: ReportTable) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders,
      rows: [
        new TableRow({
          tableHeader: true,
          children: t.head.map(
            (h, i) =>
              new TableCell({
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F3F5' },
                margins: { top: 60, bottom: 60, left: 100, right: 100 },
                children: [new Paragraph({ alignment: t.right?.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [new TextRun({ text: h, bold: true, size: 18 })] })],
              }),
          ),
        }),
        ...t.rows.map(
          (r) =>
            new TableRow({
              children: r.map(
                (c, i) =>
                  new TableCell({
                    margins: { top: 40, bottom: 40, left: 100, right: 100 },
                    children: [new Paragraph({ alignment: t.right?.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [new TextRun({ text: c, size: 18 })] })],
                  }),
              ),
            }),
        ),
      ],
    });

  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: report.title })] }),
    new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: report.subtitle, color: '59636E' })] }),
  ];
  if (report.stats.length) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders,
        rows: [
          new TableRow({
            children: report.stats.map(
              (s) =>
                new TableCell({
                  margins: { top: 100, bottom: 100, left: 120, right: 120 },
                  children: [new Paragraph({ children: [new TextRun({ text: s.value, bold: true, size: 32 })] }), new Paragraph({ children: [new TextRun({ text: s.label, size: 18, color: '59636E' })] })],
                }),
            ),
          }),
        ],
      }),
    );
  }
  for (const part of report.parts) {
    if (part.heading) children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 360 }, children: [new TextRun({ text: part.heading })] }));
    for (const b of part.blocks) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 80 }, keepNext: true, children: [new TextRun({ text: b.title })] }));
      if (b.note) children.push(new Paragraph({ keepNext: true, children: [new TextRun({ text: b.note, size: 18, color: '59636E' })] }));
      if (b.chart && b.chart.items.length) {
        const img = chartImage(b.chart);
        const w = Math.min(PAGE_W, img.width * 0.7);
        children.push(
          new Paragraph({
            keepNext: !!b.table,
            children: [new ImageRun({ type: 'png', data: img.bytes, transformation: { width: w, height: (img.height / img.width) * w }, altText: { name: b.title, title: b.title, description: b.title } })],
          }),
        );
      }
      if (b.table && b.table.rows.length) children.push(table(b.table));
    }
  }

  const doc = new Document({
    creator: 'PHILRADS',
    title: report.title,
    styles: { default: { document: { run: { font: 'Calibri', size: 21 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children }],
  });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${report.fileName}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
