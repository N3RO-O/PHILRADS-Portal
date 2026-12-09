import { manilaDayKey } from '../lib/format';
import type { PdmResponse } from '../services/pdm/pdmService';

const PREFIX = /^(brgy|bgy|barangay)\.?\s+/i;

/** "brgy. sua ,malinao" → "Sua, Malinao": the barangay as people read it, without the "Brgy." prefix. */
export function placeLabel(place: string | null | undefined): string {
  const t = (place ?? '').replace(/\s+/g, ' ').trim().replace(PREFIX, '').replace(/\s*,\s*/g, ', ').replace(/,\s*$/, '');
  if (!t) return '';
  return t === t.toLowerCase() ? t.replace(/(^|[\s,(-])(\p{L})/gu, (_, a: string, c: string) => a + c.toUpperCase()) : t;
}

/** Same barangay however it was typed: "Brgy. Sua", "sua" and "SUA" group together. */
export const placeKey = (place: string | null | undefined) => placeLabel(place).toLowerCase().replace(/[.\s]+/g, ' ').trim();

export const NO_PLACE_LABEL = 'No barangay given';

/** "2026-12-09" → "Wed, Dec 9, 2026". */
export const formatDayKey = (key: string) =>
  new Intl.DateTimeFormat('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key}T00:00:00Z`));

export interface InterviewGroup {
  key: string;
  label: string;
  rows: PdmResponse[];
}

/** Interviews by barangay (most interviewed first) or by day (newest first); each group newest first. */
export function groupInterviews(rows: PdmResponse[], by: 'place' | 'day'): InterviewGroup[] {
  const map = new Map<string, { labels: Map<string, number>; rows: PdmResponse[] }>();
  for (const r of rows) {
    const key = by === 'place' ? placeKey(r.place) : manilaDayKey(r.interviewedAt);
    const g = map.get(key) ?? { labels: new Map<string, number>(), rows: [] as PdmResponse[] };
    if (by === 'place') {
      const l = placeLabel(r.place);
      g.labels.set(l, (g.labels.get(l) ?? 0) + 1);
    }
    g.rows.push(r);
    map.set(key, g);
  }
  const groups = [...map].map(([key, g]) => ({
    key,
    label: by === 'place' ? [...g.labels].sort((a, b) => b[1] - a[1])[0][0] || NO_PLACE_LABEL : formatDayKey(key),
    rows: g.rows.sort((a, b) => b.interviewedAt.localeCompare(a.interviewedAt)),
  }));
  return by === 'place'
    ? groups.sort((a, b) => (a.key === '') !== (b.key === '') ? (a.key === '' ? 1 : -1) : b.rows.length - a.rows.length || a.label.localeCompare(b.label))
    : groups.sort((a, b) => b.key.localeCompare(a.key));
}
