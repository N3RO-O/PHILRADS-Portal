import { useRef, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { formatNumber } from '../../lib/format';
import { formatMonthKey } from '../../pdm/places';

export interface MonthCount {
  /** "2026-12" */
  key: string;
  n: number;
  completed: number;
}

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Every month from the first to the last, with the empty ones as 0 (a gap in time should look like one). */
export function fillMonths(counts: Map<string, MonthCount>, until: string): MonthCount[] {
  const keys = [...counts.keys()].sort();
  if (!keys.length) return [];
  const out: MonthCount[] = [];
  let [y, m] = keys[0].split('-').map(Number);
  const last = until > keys[keys.length - 1] ? until : keys[keys.length - 1];
  for (let guard = 0; guard < 240; guard++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    out.push(counts.get(key) ?? { key, n: 0, completed: 0 });
    if (key >= last) break;
    m++;
    if (m > 12) (m = 1), y++;
  }
  return out;
}

/**
 * Interviews by month, all time: a column per month. The months in the time filter stand out (all of
 * them when there's none); pointing at a column shows its numbers, and pressing it shows that month.
 */
export function MonthChart({ months, inFilter, onPick }: { months: MonthCount[]; inFilter: (key: string) => boolean; onPick: (key: string) => void }) {
  const [active, setActive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  if (months.length === 0) return null;
  const max = Math.max(1, ...months.map((m) => m.n));
  const a = active !== null ? months[active] : null;
  const total = months.reduce((s, m) => s + m.n, 0);

  return (
    <section className="flex flex-col gap-2" aria-label="Interviews by month">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <CalendarRange className="h-4 w-4 text-ink-soft" aria-hidden /> Interviews by month
        <span className="text-xs font-normal text-muted">{formatNumber(total)} in all</span>
      </h3>
      <div ref={box} className="relative" onPointerLeave={() => setActive(null)}>
        <div className="flex h-40 items-end gap-[2px] border-b border-line pt-5">
          {months.map((m, i) => {
            const on = inFilter(m.key);
            const h = m.n ? Math.max(4, (m.n / max) * 100) : 0;
            return (
              <button
                key={m.key}
                type="button"
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center rounded-t-md outline-none focus-visible:ring-2 focus-visible:ring-uplift"
                aria-label={`${formatMonthKey(m.key)}: ${formatNumber(m.n)} interviewed. Show this month`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => onPick(m.key)}
              >
                {m.n > 0 && i === active && (
                  <span className="absolute -top-5 text-[0.6875rem] font-semibold tabular-nums text-ink">{formatNumber(m.n)}</span>
                )}
                <span
                  className="block w-full max-w-[2.5rem] rounded-t-[4px] transition-[height,opacity] duration-500"
                  style={{ height: `${h}%`, background: 'var(--series-1)', opacity: on ? (active === null || active === i ? 1 : 0.55) : 0.22 }}
                />
              </button>
            );
          })}
        </div>
        <div className="mt-1 flex gap-[2px]" aria-hidden>
          {months.map((m, i) => {
            const [y, mo] = m.key.split('-');
            // Label every month when there are few; otherwise each quarter, with the year at January and at the start.
            const show = months.length <= 12 || (Number(mo) - 1) % 3 === 0 || i === 0;
            return (
              <span key={m.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[0.625rem] leading-tight text-muted">
                {show ? SHORT[Number(mo) - 1] : ''}
                {show && (mo === '01' || i === 0) ? <span className="block text-ink-soft">{y}</span> : null}
              </span>
            );
          })}
        </div>
        {a && (
          <div
            role="tooltip"
            className="pointer-events-none absolute top-0 z-20 w-max -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-surface-raised px-3 py-2 text-xs shadow-xl shadow-black/30"
            style={{ left: `clamp(5rem, ${((active! + 0.5) / months.length) * 100}%, calc(100% - 5rem))` }}
          >
            <p className="font-semibold text-ink">{formatMonthKey(a.key)}</p>
            <p className="mt-0.5 text-ink-soft">
              <span className="font-semibold tabular-nums text-ink">{formatNumber(a.n)}</span> interviewed
              {a.n > 0 && (
                <>
                  {' '}
                  · <span className="tabular-nums">{formatNumber(a.completed)}</span> completed
                </>
              )}
            </p>
            <p className="mt-0.5 text-muted">Press to show this month</p>
          </div>
        )}
      </div>
    </section>
  );
}
