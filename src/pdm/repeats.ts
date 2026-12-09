import type { PdmResponse } from '../services/pdm/pdmService';
import { placeOf, pdmForm } from './logic';
import { placeKey } from './places';
import type { Answer, Answers, PdmFormId } from './types';

/**
 * Possible repeats: the same household interviewed twice (by two enumerators, or twice by one).
 *
 * The forms take no names (the Shelter name is optional), so a household is matched by what's
 * asked of every household: the same form, the same barangay (and purok), and the same profile
 * answers, within a month of each other. Two different households can match, so this only warns;
 * someone who sees every interview decides which to keep.
 */

/** The household questions compared, per form. */
const PROFILE: Record<PdmFormId, string[]> = {
  assistance: ['d2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'],
  shelter: ['purok', 'sex', 'registered', 'relationship', 'household', 'groups'],
};
/** Fewer answered than this (ended at consent, mostly blank): too little to compare. */
const MIN_ANSWERED = 4;
/** Interviews further apart than this are a new monitoring round, not a repeat. */
const WINDOW_MS = 31 * 86_400_000;

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const value = (v: Answer | undefined) => (v === undefined ? '' : typeof v === 'string' ? norm(v) : Array.isArray(v) ? [...v].sort().join('+') : JSON.stringify(v));

/** The household as the form describes it, or null when there's too little to compare. */
export function householdKey(form: PdmFormId, answers: Answers, place: string | null): string | null {
  const where = placeKey(place);
  if (!where) return null;
  const vals = PROFILE[form].map((id) => value(answers[id]));
  if (vals.filter(Boolean).length < MIN_ANSWERED) return null;
  return [form, where, ...vals].join('|');
}

const keyOf = (r: PdmResponse) => householdKey(r.form, r.answers, r.place);
const nameOf = (r: PdmResponse) => (typeof r.answers.name === 'string' ? norm(r.answers.name) : '');

/** Whether two interviews look like the same household. */
function same(a: PdmResponse, b: PdmResponse, ka: string | null): boolean {
  if (a.id === b.id || !ka || ka !== keyOf(b)) return false;
  if (Math.abs(Date.parse(a.interviewedAt) - Date.parse(b.interviewedAt)) > WINDOW_MS) return false;
  // Both named, differently: two households.
  const na = nameOf(a);
  const nb = nameOf(b);
  return !(na && nb && na !== nb);
}

/** The interviews in `rows` that look like the same household as `r` (oldest first). */
export function matchesFor(r: PdmResponse, rows: PdmResponse[]): PdmResponse[] {
  const k = keyOf(r);
  if (!k) return [];
  return rows.filter((x) => same(r, x, k)).sort((a, b) => a.interviewedAt.localeCompare(b.interviewedAt));
}

/** Every interview that has a possible repeat, with the ones it matches. */
export function findRepeats(rows: PdmResponse[]): Map<string, PdmResponse[]> {
  const byKey = new Map<string, PdmResponse[]>();
  for (const r of rows) {
    const k = keyOf(r);
    if (k) byKey.set(k, [...(byKey.get(k) ?? []), r]);
  }
  const out = new Map<string, PdmResponse[]>();
  for (const [k, group] of byKey) {
    if (group.length < 2) continue;
    for (const r of group) {
      const m = group.filter((x) => same(r, x, k));
      if (m.length) out.set(r.id, m);
    }
  }
  return out;
}

/** The interview being filled in, as it would be sent, for checking before sending. */
export function draftAsResponse(formId: PdmFormId, id: string, answers: Answers, interviewedAt: string): PdmResponse | null {
  const form = pdmForm(formId);
  if (!form) return null;
  return { id, form: formId, formVersion: form.version, answers, place: placeOf(form, answers), endedEarly: null, interviewedAt, enumeratorId: null, enumeratorName: '' };
}
