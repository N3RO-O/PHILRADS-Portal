import { countRows, reportFileName, share, type Report, type ReportBlock } from '../lib/report/types';
import { formatMonthKey, placeKey, type InterviewGroup } from './places';
import { countAnswers } from './counts';
import { HIGHLIGHTS, type Highlight } from './highlights';
import { questionTitle } from './logic';
import type { PdmForm, Question } from './types';
import type { PdmResponse } from '../services/pdm/pdmService';

const n = (v: number) => v.toLocaleString('en-PH');
const HEAD = ['Answer', 'Count', 'Share'];

/** One choice question: a chart (a pie for one answer each and a few choices, bars otherwise) and its table. */
function questionBlock(q: Question, rows: PdmResponse[], title: string, withChart: boolean): ReportBlock | null {
  if (q.kind === 'grid') {
    const asked = rows.filter((r) => r.answers[q.id] && typeof r.answers[q.id] === 'object');
    if (!asked.length) return null;
    return {
      title,
      table: {
        head: ['Item', q.cols[0].label, 'Answered', 'Share'],
        right: [1, 2, 3],
        rows: q.rows.map((row) => {
          const got = asked.filter((r) => (r.answers[q.id] as Record<string, string>)[row.id] === q.cols[0].value).length;
          const of = asked.filter((r) => (r.answers[q.id] as Record<string, string>)[row.id]).length;
          return [row.label, n(got), n(of), share(got, of)];
        }),
      },
    };
  }
  const { items, of } = countAnswers(q, rows);
  if (!of) return null;
  const multi = q.kind === 'multi';
  const all = items.map((it) => ({ label: it.label, value: it.n }));
  // Several answers each: the most picked first, in the chart and the table alike.
  const list = multi ? [...all].sort((a, b) => b.value - a.value) : all;
  return {
    title,
    note: `${n(of)} answered${multi ? '. People could pick several answers, so the shares add up to more than 100%.' : '.'}`,
    chart: withChart ? { kind: !multi && items.length <= 6 ? 'pie' : 'bar', items: list } : undefined,
    table: { head: HEAD, right: [1, 2], rows: countRows(list, of) },
  };
}

/**
 * The PDM report for Word or PDF: the key figures, the overview's tiles as charts, interviews by
 * month and by barangay, then every choice question of the form as a table.
 */
export function pdmReport({
  form,
  rows,
  where,
  when,
  today,
  months,
  byPlace,
}: {
  form: PdmForm;
  rows: PdmResponse[];
  /** "All barangays" or the barangay picked. */
  where: string;
  /** "All time" or the time picked. */
  when: string;
  today: string;
  months: { key: string; n: number }[];
  byPlace: InterviewGroup[] | null;
}): Report {
  const ended = rows.filter((r) => r.endedEarly).length;
  const places = new Set(rows.map((r) => placeKey(r.place)).filter(Boolean)).size;
  const find = (id: string) => form.sections.flatMap((s) => s.questions).find((q) => q.id === id);
  const tiles = (list: Highlight[]) => list.map((h) => find(h.id) && questionBlock(find(h.id)!, rows, h.title, true)).filter((b): b is ReportBlock => !!b);
  const shownMonths = months.length > 24 ? months.slice(-24) : months;
  const report: Report = {
    title: `${form.short} report`,
    subtitle: `${where} · ${when} · ${n(rows.length)} interviews · made ${new Date(`${today}T12:00:00`).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}`,
    stats: [
      { label: 'Interviewed', value: n(rows.length) },
      { label: 'Completed', value: n(rows.length - ended) },
      { label: 'Ended early', value: n(ended) },
      { label: places === 1 ? 'Barangay' : 'Barangays', value: n(places) },
    ],
    fileName: reportFileName(`PDM ${form.short} ${where === 'All barangays' ? '' : where} ${when === 'All time' ? '' : when}`, today),
    parts: [
      { heading: 'Who we interviewed', blocks: tiles(HIGHLIGHTS[form.id].who) },
      { heading: 'What they told us', blocks: tiles(HIGHLIGHTS[form.id].said) },
      {
        heading: 'When and where',
        blocks: ([
          shownMonths.length > 1 && {
            title: 'Interviews by month',
            note: months.length > shownMonths.length ? 'The last 24 months.' : undefined,
            chart: { kind: 'column' as const, items: shownMonths.map((m) => ({ label: formatMonthKey(m.key).replace(' ', '\n'), value: m.n })) },
            table: { head: ['Month', 'Interviews'], right: [1], rows: shownMonths.filter((m) => m.n).map((m) => [formatMonthKey(m.key), n(m.n)]) },
          },
          byPlace &&
            byPlace.length > 1 && {
              title: 'Interviews by barangay',
              note: byPlace.length > 10 ? 'The chart shows the ten with the most; the table has them all.' : undefined,
              chart: { kind: 'bar' as const, items: byPlace.slice(0, 10).map((g) => ({ label: g.label, value: g.rows.length })) },
              table: { head: ['Barangay', 'Interviews', 'Share'], right: [1, 2], rows: byPlace.map((g) => [g.label, n(g.rows.length), share(g.rows.length, rows.length)]) },
            },
        ] as (ReportBlock | false | null)[]).filter((b): b is ReportBlock => !!b),
      },
    ],
  };
  // Every other choice question, part by part, as tables (the tiles above already have charts).
  const shown = new Set([...HIGHLIGHTS[form.id].who, ...HIGHLIGHTS[form.id].said].map((h) => h.id));
  for (const s of form.sections) {
    if (s.id === 'consent') continue;
    const blocks = s.questions
      .filter((q) => !shown.has(q.id) && (q.kind === 'single' || q.kind === 'multi' || q.kind === 'grid'))
      .map((q) => questionBlock(q, rows, questionTitle(q), false))
      .filter((b): b is ReportBlock => !!b);
    if (blocks.length) report.parts.push({ heading: `Every answer: ${s.short ?? s.title}`, blocks });
  }
  return report;
}
