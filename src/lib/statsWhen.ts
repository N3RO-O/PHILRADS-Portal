import type { ProgramActivity } from '../services/activities/types';

/**
 * The time a Statistics view covers: all time, this year, this month, one year ("2025"), one month
 * ("2025-11") or a range of days. The chart over time picks its steps from it: years for all time,
 * months for a year, days for a month, and for a range whatever fits its length.
 */
export type StatsWhen =
  | { kind: 'all' }
  | { kind: 'year'; year: number }
  | { kind: 'month'; month: string }
  | { kind: 'range'; from: string; to: string };

export type Step = 'year' | 'month' | 'day';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = MONTHS.map((m) => m.slice(0, 3));

export const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
export const dayName = (key: string) => `${SHORT[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8, 10))}, ${key.slice(0, 4)}`;

/** When a record happened, as a day ("2026-03-02"), or null when only its year is known. */
export const dayOf = (a: ProgramActivity) => a.startDate ?? a.endDate;

/** Whether a record falls in the time picked. One with only a year counts for its year and all time. */
export function inWhen(a: ProgramActivity, w: StatsWhen): boolean {
  if (w.kind === 'all') return true;
  if (w.kind === 'year') return a.year === w.year;
  const d = dayOf(a);
  if (!d) return false;
  if (w.kind === 'month') return d.startsWith(w.month);
  return (!w.from || d >= w.from) && (!w.to || d <= w.to);
}

/** "All time", "2025", "November 2025", "Mar 2, 2026 to Apr 30, 2026". */
export function whenText(w: StatsWhen): string {
  if (w.kind === 'all') return 'All time';
  if (w.kind === 'year') return String(w.year);
  if (w.kind === 'month') return monthName(w.month);
  if (w.from && w.to) return `${dayName(w.from)} to ${dayName(w.to)}`;
  if (w.from) return `From ${dayName(w.from)}`;
  if (w.to) return `Up to ${dayName(w.to)}`;
  return 'All time';
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The steps of the chart over time for this view. */
export function stepFor(w: StatsWhen, list: ProgramActivity[]): Step {
  if (w.kind === 'all') return 'year';
  if (w.kind === 'year') return 'month';
  if (w.kind === 'month') return 'day';
  const days = list.map(dayOf).filter((d): d is string => !!d).sort();
  const from = w.from || days[0];
  const to = w.to || days[days.length - 1];
  if (!from || !to) return 'month';
  const span = daysBetween(from, to);
  return span <= 62 ? 'day' : span <= 1100 ? 'month' : 'year';
}

export interface Bucket {
  /** "2026", "2026-03" or "2026-03-02". */
  key: string;
  /** Under the column: "2026", "Mar\n2026", "2". */
  label: string;
  /** In full: "2026", "March 2026", "Mar 2, 2026". */
  name: string;
  list: ProgramActivity[];
}

function nextKey(key: string, step: Step): string {
  if (step === 'year') return String(Number(key) + 1);
  if (step === 'month') {
    let [y, m] = key.split('-').map(Number);
    m++;
    if (m > 12) (m = 1), y++;
    return `${y}-${String(m).padStart(2, '0')}`;
  }
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * The records in steps of a year, month or day, every step from the first to the last (empty ones
 * too, so a gap looks like one). For a year or a month picked, the steps cover all of it. Records
 * without a day can't go in months or days; they're returned apart as `undated`.
 */
export function buckets(list: ProgramActivity[], w: StatsWhen, step: Step): { buckets: Bucket[]; undated: ProgramActivity[] } {
  const keyOf = (a: ProgramActivity) => (step === 'year' ? String(a.year) : dayOf(a)?.slice(0, step === 'month' ? 7 : 10) ?? null);
  const undated = list.filter((a) => keyOf(a) === null);
  const keys = list.map(keyOf).filter((k): k is string => !!k).sort();
  let first = keys[0];
  let last = keys[keys.length - 1];
  if (w.kind === 'year' && step === 'month') (first = `${w.year}-01`), (last = `${w.year}-12`);
  if (w.kind === 'month' && step === 'day') {
    first = `${w.month}-01`;
    const end = new Date(Date.UTC(Number(w.month.slice(0, 4)), Number(w.month.slice(5, 7)), 0));
    last = end.toISOString().slice(0, 10);
  }
  if (w.kind === 'range' && step === 'day') {
    if (w.from) first = w.from;
    if (w.to) last = w.to;
  }
  if (!first || !last) return { buckets: [], undated };
  const out: Bucket[] = [];
  for (let k = first, guard = 0; k <= last && guard < 400; k = nextKey(k, step), guard++) {
    const label = step === 'year' ? k : step === 'month' ? `${SHORT[Number(k.slice(5, 7)) - 1]}\n${k.slice(0, 4)}` : String(Number(k.slice(8, 10)));
    const name = step === 'year' ? k : step === 'month' ? monthName(k) : dayName(k);
    out.push({ key: k, label, name, list: list.filter((a) => keyOf(a) === k) });
  }
  return { buckets: out, undated };
}
