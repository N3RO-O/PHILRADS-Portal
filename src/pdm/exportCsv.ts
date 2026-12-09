import { toCsv, type CsvColumn } from '../lib/csv';
import type { PdmResponse } from '../services/pdm/pdmService';
import { allQuestions, answerText, questionTitle } from './logic';
import type { PdmForm } from './types';

/** "2026-12-09 14:05", Manila time: sorts correctly and Excel reads it as a date. */
const stamp = (iso: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};

/** One row per interview, one column per question (a table question gets a column per row). */
export function pdmCsv(form: PdmForm, rows: PdmResponse[]): string {
  const columns: CsvColumn<PdmResponse>[] = [
    { header: 'Interview ID', value: (r) => r.id },
    { header: 'Date of interview', value: (r) => stamp(r.interviewedAt) },
    { header: 'Enumerator', value: (r) => r.enumeratorName },
    { header: 'Place', value: (r) => r.place ?? '' },
    { header: 'Ended early', value: (r) => r.endedEarly ?? '' },
    { header: 'Corrected', value: (r) => (r.editedAt ? `${stamp(r.editedAt)}${r.editedByName ? ` by ${r.editedByName}` : ''}` : '') },
  ];
  for (const q of allQuestions(form)) {
    if (q.kind === 'grid') {
      for (const row of q.rows) {
        columns.push({
          header: `${q.no ? `${q.no}. ` : ''}${row.label}`,
          value: (r) => {
            const v = r.answers[q.id];
            const picked = v && typeof v === 'object' && !Array.isArray(v) ? v[row.id] : undefined;
            return picked ? q.cols.find((c) => c.value === picked)?.label ?? picked : '';
          },
        });
      }
    } else {
      columns.push({ header: questionTitle(q), value: (r) => answerText(q, r.answers) });
    }
  }
  return toCsv(rows, columns);
}
