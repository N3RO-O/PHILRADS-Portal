import { ASSISTANCE_FORM } from './assistanceForm';
import { SHELTER_FORM } from './shelterForm';
import type { Answer, Answers, PdmForm, PdmFormId, Question, Section } from './types';

export const PDM_FORMS: PdmForm[] = [ASSISTANCE_FORM, SHELTER_FORM];
export const pdmForm = (id: string): PdmForm | undefined => PDM_FORMS.find((f) => f.id === id);

/** The key an "Others / Iba pa" text is kept under. */
export const otherKey = (q: Question) => `${q.id}__other`;
/** Where a place question keeps its list pick ("<area code>|<town>|<barangay>") and its purok or street. */
export const pickKey = (q: Question) => `${q.id}__pick`;
export const streetKey = (q: Question) => `${q.id}__street`;

/** Whether an answer has something in it. */
export function answered(v: Answer | undefined): boolean {
  if (v === undefined) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  return Object.values(v).some(Boolean);
}

/** Whether this answer to `q` ends the interview. */
function endsWith(q: Question, v: Answer | undefined): boolean {
  if (q.kind !== 'single' && q.kind !== 'multi') return false;
  const picked = typeof v === 'string' ? [v] : Array.isArray(v) ? v : [];
  return q.choices.some((c) => c.ends && picked.includes(c.value));
}

export interface Visible {
  section: Section;
  questions: Question[];
}

export interface Plan {
  /** Sections with at least one question to ask, in order, with only the questions to ask. */
  steps: Visible[];
  /** The question whose answer ended the interview early, if one did. */
  endedBy: Question | null;
}

/**
 * Which questions to ask, given the answers so far: skips questions whose `showIf` is false, and after
 * an answer that ends the interview asks only the follow-ups marked `afterEnd`.
 */
export function planFor(form: PdmForm, a: Answers): Plan {
  let endedBy: Question | null = null;
  const steps: Visible[] = [];
  for (const section of form.sections) {
    const questions: Question[] = [];
    for (const q of section.questions) {
      if (endedBy && !q.afterEnd) continue;
      if (q.showIf && !q.showIf(a)) continue;
      questions.push(q);
      if (!endedBy && endsWith(q, a[q.id])) endedBy = q;
    }
    if (questions.length) steps.push({ section, questions });
  }
  return { steps, endedBy };
}

/** Why an interview ended early, for lists and the Excel file. */
export function endReason(form: PdmForm, a: Answers): string | null {
  const { endedBy } = planFor(form, a);
  if (!endedBy) return null;
  if (endedBy.id === 'consent') return 'Did not agree to take part';
  if (form.id === 'assistance' && endedBy.id === 'q1') return 'Received no assistance';
  if (form.id === 'shelter' && endedBy.id === 's1') return 'Did not receive the kit';
  return 'Ended early';
}

/** Only the answers to questions that are asked: what was typed before a skip changed is dropped. */
export function keepAsked(form: PdmForm, a: Answers): Answers {
  const asked = planFor(form, a).steps.flatMap((s) => s.questions);
  const out: Answers = {};
  for (const q of asked) {
    const v = a[q.id];
    if (!answered(v)) continue;
    out[q.id] = typeof v === 'string' ? v.trim() : v;
    const ok = otherKey(q);
    const picked = typeof v === 'string' ? [v] : Array.isArray(v) ? v : [];
    if (q.kind === 'place') for (const k of [pickKey(q), streetKey(q)]) if (answered(a[k])) out[k] = (a[k] as string).trim();
    if ((q.kind === 'single' || q.kind === 'multi') && q.choices.some((c) => c.other && picked.includes(c.value)) && answered(a[ok])) out[ok] = (a[ok] as string).trim();
  }
  return out;
}

/** The place an interview was in (barangay), from the form's place question. */
export const placeOf = (form: PdmForm, a: Answers) => {
  const v = a[form.placeQuestion];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
};

/** An answer as words: "Yes", "Rope; Hammer", "Others: …". */
export function answerText(q: Question, a: Answers): string {
  const v = a[q.id];
  if (!answered(v)) return '';
  if (q.kind === 'text') return String(v);
  if (q.kind === 'place') {
    const street = a[streetKey(q)];
    return typeof street === 'string' && street.trim() ? `${street.trim()}, ${String(v)}` : String(v);
  }
  if (q.kind === 'grid') {
    const rows = v as Record<string, string>;
    return q.rows
      .filter((r) => rows[r.id])
      .map((r) => `${r.label}: ${q.cols.find((c) => c.value === rows[r.id])?.label ?? rows[r.id]}`)
      .join('; ');
  }
  const picked = typeof v === 'string' ? [v] : (v as string[]);
  return picked
    .map((p) => {
      const c = q.choices.find((x) => x.value === p);
      if (!c) return p;
      const other = c.other ? a[otherKey(q)] : undefined;
      return other ? `${c.label}: ${other}` : c.label;
    })
    .join('; ');
}

/** "Q12" or the question's label, for headings and Excel columns. */
export const questionTitle = (q: Question) => (q.no ? `${q.no}. ${q.label}` : q.label);

/** Every question of a form, in order. */
export const allQuestions = (form: PdmForm) => form.sections.flatMap((s) => s.questions);

export type { PdmFormId };
