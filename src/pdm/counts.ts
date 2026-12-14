import { answered } from './logic';
import type { Question } from './types';
import type { PdmResponse } from '../services/pdm/pdmService';

export interface AnswerCount {
  key: string;
  label: string;
  tl?: string;
  n: number;
}

/**
 * How many picked each choice of a choice question, out of those who answered it (`of`).
 * For a question with several answers each, the counts can add up to more than `of`.
 */
export function countAnswers(q: Question, rows: PdmResponse[]): { items: AnswerCount[]; of: number } {
  if (q.kind !== 'single' && q.kind !== 'multi') return { items: [], of: 0 };
  const asked = rows.filter((r) => answered(r.answers[q.id]));
  const items = q.choices.map((c) => ({
    key: c.value,
    label: c.label,
    tl: c.tl,
    n: asked.filter((r) => {
      const v = r.answers[q.id];
      return v === c.value || (Array.isArray(v) && v.includes(c.value));
    }).length,
  }));
  return { items, of: asked.length };
}
