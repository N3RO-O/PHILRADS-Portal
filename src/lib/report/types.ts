/**
 * A report that can be downloaded for Word (.docx) or saved as a PDF (the browser's print
 * dialog). Both are made from the same plain description, so the charts and tables match.
 */
export interface ReportItem {
  label: string;
  value: number;
  /** Its own colour (a program's), instead of the next in the chart palette. */
  color?: string;
}

export interface ReportChart {
  /** pie: shares of one whole (a few items). bar: a ranked list. column: a count over time. */
  kind: 'pie' | 'bar' | 'column';
  items: ReportItem[];
  /** How a value is written on the chart (default: a whole number). */
  format?: (n: number) => string;
}

export interface ReportTable {
  head: string[];
  rows: string[][];
  /** Columns aligned right (numbers). */
  right?: number[];
}

export interface ReportBlock {
  title: string;
  note?: string;
  chart?: ReportChart;
  table?: ReportTable;
}

export interface ReportPart {
  /** A heading over the blocks that follow it. */
  heading?: string;
  blocks: ReportBlock[];
}

export interface Report {
  title: string;
  /** What is counted, for example "Barangay: all · When: 2026". */
  subtitle: string;
  stats: { label: string; value: string }[];
  parts: ReportPart[];
  /** The file name without its extension. */
  fileName: string;
}

/** The share of a whole, rounded: "62%". */
export const share = (n: number, of: number) => `${of ? Math.round((n / of) * 100) : 0}%`;

/** Rows of a count table, with the share of the total. */
export function countRows(items: ReportItem[], of: number, format: (n: number) => string = (n) => n.toLocaleString('en-PH')): string[][] {
  return items.map((it) => [it.label, format(it.value), share(it.value, of)]);
}

/** A file-name-safe version of a title, with today's date. */
export function reportFileName(title: string, day: string) {
  return `${title.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, '-')}-${day}`;
}
