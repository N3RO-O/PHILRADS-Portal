import { chartImage } from './chartImage';
import type { Report } from './types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The report as a printable page: A4, charts as pictures, tables that carry their headings over page breaks. */
export function reportHtml(report: Report) {
  const body: string[] = [`<h1>${esc(report.title)}</h1>`, `<p class="sub">${esc(report.subtitle)}</p>`];
  if (report.stats.length) body.push(`<div class="stats">${report.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}</div>`);
  for (const part of report.parts) {
    if (part.heading) body.push(`<h2>${esc(part.heading)}</h2>`);
    for (const b of part.blocks) {
      const parts = [`<h3>${esc(b.title)}</h3>`];
      if (b.note) parts.push(`<p class="note">${esc(b.note)}</p>`);
      if (b.chart && b.chart.items.length) {
        const img = chartImage(b.chart);
        parts.push(`<img src="${img.dataUrl}" alt="${esc(b.title)}" style="max-width:${Math.round(img.width * 0.72)}px">`);
      }
      const chart = `<section class="block">${parts.join('')}</section>`;
      const t = b.table;
      const table =
        t && t.rows.length
          ? `<table><thead><tr>${t.head.map((h, i) => `<th${t.right?.includes(i) ? ' class="r"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows
              .map((r) => `<tr>${r.map((c, i) => `<td${t.right?.includes(i) ? ' class="r"' : ''}>${esc(c)}</td>`).join('')}</tr>`)
              .join('')}</tbody></table>`
          : '';
      body.push(chart + table);
    }
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(report.fileName)}</title><style>
@page { size: A4; margin: 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 10.5pt/1.45 "Segoe UI", Roboto, Arial, sans-serif; color: #1f2328; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 20pt; margin: 0 0 2px; }
h2 { font-size: 14pt; margin: 20px 0 4px; padding-top: 8px; border-top: 2px solid #1f2328; }
h3 { font-size: 11.5pt; margin: 14px 0 4px; }
.sub, .note { color: #59636e; margin: 0 0 8px; }
.note { font-size: 9pt; }
.stats { display: grid; grid-template-columns: repeat(${Math.min(report.stats.length, 5)}, 1fr); gap: 8px; margin: 10px 0 6px; }
.stats div { border: 1px solid #d0d5db; border-radius: 8px; padding: 8px 10px; }
.stats b { display: block; font-size: 15pt; white-space: nowrap; }
.stats span { color: #59636e; font-size: 9pt; }
.block { break-inside: avoid; }
img { display: block; width: 100%; height: auto; margin: 4px 0 6px; }
table { width: 100%; border-collapse: collapse; font-size: 9pt; margin-bottom: 4px; }
th, td { border: 1px solid #d0d5db; padding: 3px 6px; text-align: left; vertical-align: top; }
th { background: #f1f3f5; }
tr { break-inside: avoid; }
.r { text-align: right; white-space: nowrap; }
</style></head><body>${body.join('\n')}</body></html>`;
}

/**
 * Opens the print dialog for the report, where "Save as PDF" makes the PDF. The page is printed
 * from a hidden frame, so the app stays as it is.
 */
export function saveAsPdf(report: Report) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  const title = document.title;
  const done = () => {
    document.title = title;
    setTimeout(() => frame.remove(), 1000);
  };
  frame.onload = () => {
    const w = frame.contentWindow;
    if (!w) return done();
    // The PDF is named after the page's title.
    document.title = report.fileName;
    w.addEventListener('afterprint', done, { once: true });
    w.focus();
    w.print();
    // Some browsers don't send afterprint from a frame.
    setTimeout(() => (document.title = title), 4000);
  };
  frame.srcdoc = reportHtml(report);
  document.body.appendChild(frame);
}
