import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { formatNumber } from '../../lib/format';

export interface ChoiceCount {
  key: string;
  label: string;
  tl?: string;
  n: number;
}

/** Pie charts only for a question with one answer each and a few choices: past six the slices get too thin to compare. */
export const PIE_MAX = 6;
const series = (i: number) => `var(--series-${(i % 8) + 1})`;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** One ring slice from angle a0 to a1 (radians, 0 at the top, clockwise). */
function ringPath(a0: number, a1: number, R: number, r: number) {
  const pt = (a: number, rad: number) => `${(Math.sin(a) * rad).toFixed(3)} ${(-Math.cos(a) * rad).toFixed(3)}`;
  if (a1 - a0 >= Math.PI * 2 - 1e-6) return `M 0 ${-R} A ${R} ${R} 0 1 1 0 ${R} A ${R} ${R} 0 1 1 0 ${-R} Z M 0 ${-r} A ${r} ${r} 0 1 0 0 ${r} A ${r} ${r} 0 1 0 0 ${-r} Z`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${pt(a0, R)} A ${R} ${R} 0 ${large} 1 ${pt(a1, R)} L ${pt(a1, r)} A ${r} ${r} 0 ${large} 0 ${pt(a0, r)} Z`;
}

/**
 * How people answered one choice question: a coloured bar for each choice, and a pie (a ring) too when
 * each person gave one answer and there are a few choices, otherwise bars alone. The bars carry
 * the names, counts and percentages, so they're the legend too. Hovering, focusing or tapping a
 * slice or a bar shows its numbers and picks it out in both.
 */
export function ChoiceChart({ items, of, multi, ring = false }: { items: ChoiceCount[]; of: number; multi: boolean; ring?: boolean }) {
  // Bars alone by default: a page of rings is hard to read. A ring only when asked for.
  const pie = ring && !multi && items.length <= PIE_MAX && of > 0;
  // Each choice its own colour, up to the eight colours that stay apart; past that, one colour.
  const colored = items.length <= 8;
  const [active, setActive] = useState<number | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const place = (e: ReactPointerEvent | { currentTarget: Element }, center = false) => {
    const b = box.current?.getBoundingClientRect();
    if (!b) return;
    if (!center && 'clientX' in e) return setTip({ x: e.clientX - b.left, y: e.clientY - b.top });
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ x: r.left + r.width / 2 - b.left, y: r.top - b.top + 4 });
  };
  const show = (i: number) => (e: ReactPointerEvent) => {
    setActive(i);
    place(e);
  };
  const hide = () => {
    setActive(null);
    setTip(null);
  };

  const R = 80;
  const r = 50;
  let angle = 0;
  const slices = items.map((it, i) => {
    const a0 = angle;
    angle += of ? (it.n / of) * Math.PI * 2 : 0;
    return { i, it, a0, a1: angle };
  });
  const a = active !== null ? items[active] : null;

  return (
    <div ref={box} className="relative" onPointerLeave={hide}>
      <div className={pie ? 'grid items-center gap-5 sm:grid-cols-[10rem_1fr]' : ''}>
        {pie && (
          <svg viewBox="-82 -82 164 164" className="mx-auto h-40 w-40 overflow-visible" role="img" aria-label={items.map((it) => `${it.label}: ${pct(it.n, of)}%`).join(', ')}>
            {slices
              .filter((s) => s.it.n > 0)
              .map((s) => (
                <path
                  key={s.it.key}
                  d={ringPath(s.a0, s.a1, active === s.i ? R + 2 : R, r)}
                  fill={series(s.i)}
                  fillRule="evenodd"
                  // A 2px gap of the card's colour between slices.
                  stroke="rgb(var(--surface))"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  opacity={active === null || active === s.i ? 1 : 0.35}
                  className="cursor-pointer transition-opacity"
                  onPointerEnter={show(s.i)}
                  onPointerMove={(e) => place(e)}
                  onPointerDown={show(s.i)}
                />
              ))}
            <text y="-2" textAnchor="middle" className="fill-ink text-[1.375rem] font-semibold tabular-nums">
              {a ? `${pct(a.n, of)}%` : formatNumber(of)}
            </text>
            <text y="16" textAnchor="middle" className="fill-ink-soft text-[0.6875rem]">
              {a ? a.label.slice(0, 16) : 'answered'}
            </text>
          </svg>
        )}
        <ul className="flex flex-col gap-1">
          {items.map((it, i) => {
            const p = pct(it.n, of);
            const on = active === i;
            return (
              <li
                key={it.key}
                tabIndex={0}
                aria-label={`${it.label}: ${formatNumber(it.n)} of ${formatNumber(of)}, ${p}%`}
                className={`flex cursor-default flex-col gap-1 rounded-lg px-2 py-1.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-uplift ${on ? 'bg-surface-raised' : ''} ${active !== null && !on ? 'opacity-60' : ''}`}
                onPointerEnter={show(i)}
                onPointerMove={(e) => place(e)}
                onPointerDown={show(i)}
                onFocus={(e) => (setActive(i), place(e, true))}
                onBlur={hide}
              >
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-baseline gap-2 text-ink">
                    {colored && <span className="h-2.5 w-2.5 shrink-0 translate-y-px rounded-sm" style={{ background: series(i) }} aria-hidden />}
                    <span>
                      {it.label}
                      {it.tl && <span className="ml-1.5 text-xs italic text-muted">{it.tl}</span>}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-soft">
                    {formatNumber(it.n)} <span className="text-xs text-muted">({p}%)</span>
                  </span>
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
                  <span className={`block h-full rounded-full transition-[width] duration-500 ${colored ? '' : 'bg-burgundy-500'}`} style={{ width: `${p}%`, background: colored ? series(i) : undefined }} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {a && tip && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-20 w-max max-w-[16rem] -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-surface-raised px-3 py-2 text-xs shadow-xl shadow-black/30"
          style={{ left: Math.min(Math.max(tip.x, 90), (box.current?.clientWidth ?? 0) - 90), top: tip.y - 10 }}
        >
          <p className="flex items-center gap-2 font-semibold text-ink">
            {colored && <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: series(active!) }} aria-hidden />}
            {a.label}
          </p>
          <p className="mt-0.5 text-ink-soft">
            <span className="font-semibold tabular-nums text-ink">{formatNumber(a.n)}</span> of {formatNumber(of)} {multi ? 'picked this' : 'who answered'} ·{' '}
            <span className="font-semibold tabular-nums text-ink">{pct(a.n, of)}%</span>
          </p>
        </div>
      )}
    </div>
  );
}
