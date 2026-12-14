import { useState, type ReactNode } from 'react';
import { CalendarRange, HandHeart, Lock, MapPin, Shapes } from 'lucide-react';
import { formatNumber } from '../../lib/format';
import { topDonors } from '../../lib/donors';
import type { Bucket, Step } from '../../lib/statsWhen';
import { PROGRAMS, type ProgramActivity, type ProgramKey } from '../../services/activities/types';

export const peso = (n: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(n);
export const pesoShort = (n: number) => `₱${new Intl.NumberFormat('en-PH', { notation: 'compact', maximumFractionDigits: 1 }).format(n)}`;
export const people = (list: ProgramActivity[]) => list.reduce((t, a) => t + (a.individualsServed ?? 0), 0);
export const households = (list: ProgramActivity[]) => list.reduce((t, a) => t + (a.householdsServed ?? 0), 0);
export const amount = (list: ProgramActivity[]) => list.reduce((t, a) => t + (a.funding ?? 0), 0);
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function Tile({ title, icon: Icon, note, className = '', children }: { title: string; icon: typeof MapPin; note?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`tile flex flex-col gap-3 p-4 ${className}`} aria-label={title}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Icon className="h-4 w-4 text-ink-soft" aria-hidden /> {title}
        </h3>
        {note && <span className="text-right text-xs text-muted">{note}</span>}
      </div>
      {children}
    </section>
  );
}

const STEP_TITLE: Record<Step, string> = { year: 'Projects by year', month: 'Projects by month', day: 'Projects by day' };

/**
 * Projects over time, in the steps that suit the time picked (years, months or days). Pointing at
 * or tapping a column shows its figures; pressing a year or a month shows only it.
 */
export function OverTime({ step, buckets, undated, onPick, showAmount }: { step: Step; buckets: Bucket[]; undated: number; onPick: (b: Bucket) => void; showAmount: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...buckets.map((b) => b.list.length));
  const every = Math.ceil(buckets.length / (step === 'day' ? 10 : 14));
  const b = active !== null ? buckets[active] : null;
  const total = buckets.reduce((t, x) => t + x.list.length, 0);
  const drill = step !== 'day';
  return (
    <Tile
      title={STEP_TITLE[step]}
      icon={CalendarRange}
      className="lg:col-span-2"
      note={undated ? `${formatNumber(undated)} without a day not shown` : drill ? `Press a ${step} to see it` : undefined}
    >
      <div className="min-h-[2.5rem] text-sm" aria-live="polite">
        {b ? (
          <p>
            <span className="font-semibold text-ink">{b.name}:</span> <span className="tabular-nums text-ink">{formatNumber(b.list.length)}</span> <span className="text-ink-soft">{b.list.length === 1 ? 'project' : 'projects'}</span>
            <span className="text-ink-soft">
              {' '}
              · {formatNumber(people(b.list))} people{showAmount && amount(b.list) > 0 ? ` · ${peso(amount(b.list))}` : ''}
            </span>
          </p>
        ) : (
          <p className="text-ink-soft">
            <span className="font-display text-2xl tabular-nums tracking-wide text-ink">{formatNumber(total)}</span> projects. Point at a column for its figures.
          </p>
        )}
      </div>
      {buckets.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No dated projects in this time.</p>
      ) : (
        <div onPointerLeave={() => setActive(null)}>
          <div className="flex h-44 items-end gap-[3px] border-b border-line">
            {buckets.map((x, i) => {
              const h = (x.list.length / max) * 100;
              return (
                <button
                  key={x.key}
                  type="button"
                  className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end outline-none"
                  aria-label={`${x.name}: ${x.list.length} projects`}
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => drill && x.list.length && onPick(x)}
                >
                  {buckets.length <= 16 && x.list.length > 0 && <span className="mb-1 text-[0.6875rem] font-semibold tabular-nums text-ink-soft">{x.list.length}</span>}
                  <span
                    className={`w-full max-w-[3rem] rounded-t-md transition-opacity group-focus-visible:ring-2 group-focus-visible:ring-uplift ${active !== null && active !== i ? 'opacity-40' : ''}`}
                    style={{ height: `${Math.max(h, x.list.length ? 2 : 0)}%`, background: 'var(--series-1)' }}
                  />
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-[3px]" aria-hidden>
            {buckets.map((x, i) => (
              <span key={x.key} className="min-w-0 flex-1 whitespace-pre text-center text-[0.625rem] leading-tight text-muted">
                {i % every === 0 ? x.label : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </Tile>
  );
}

/** A small ring of shares. */
function Ring({ parts, of, center, sub }: { parts: { key: string; n: number; color: string; label: string }[]; of: number; center: string; sub: string }) {
  const R = 46;
  const r = 30;
  let a = 0;
  const pt = (t: number, rad: number) => `${(Math.sin(t) * rad).toFixed(2)} ${(-Math.cos(t) * rad).toFixed(2)}`;
  return (
    <svg viewBox="-48 -48 96 96" className="h-28 w-28 shrink-0" role="img" aria-label={parts.map((p) => `${p.label}: ${pct(p.n, of)}%`).join(', ')}>
      {parts.map((p) => {
        if (!p.n || !of) return null;
        const a0 = a;
        a += (p.n / of) * Math.PI * 2;
        if (a - a0 >= Math.PI * 2 - 1e-6) return <circle key={p.key} r={(R + r) / 2} fill="none" stroke={p.color} strokeWidth={R - r} />;
        const large = a - a0 > Math.PI ? 1 : 0;
        return <path key={p.key} d={`M ${pt(a0, R)} A ${R} ${R} 0 ${large} 1 ${pt(a, R)} L ${pt(a, r)} A ${r} ${r} 0 ${large} 0 ${pt(a0, r)} Z`} fill={p.color} stroke="rgb(var(--surface-sunken))" strokeWidth={1.5} />;
      })}
      <text y="-1" textAnchor="middle" className="fill-ink text-[1rem] font-semibold tabular-nums">
        {center}
      </text>
      <text y="13" textAnchor="middle" className="fill-ink-soft text-[0.5625rem]">
        {sub}
      </text>
    </svg>
  );
}

/** Projects by category: a ring and each category's projects and people. Pressing one shows only it. */
export function ByCategory({ list, active, onPick }: { list: ProgramActivity[]; active: ProgramKey | 'all'; onPick: (k: ProgramKey | 'all') => void }) {
  const parts = PROGRAMS.map((p) => ({ key: p.key, label: p.short, color: p.color, n: list.filter((a) => a.program === p.key).length, list: list.filter((a) => a.program === p.key) })).filter((p) => p.n > 0);
  return (
    <Tile title="By category" icon={Shapes}>
      {parts.length === 0 ? (
        <p className="text-sm text-muted">No projects.</p>
      ) : (
        <div className="flex items-center gap-4">
          <Ring parts={parts} of={list.length} center={formatNumber(list.length)} sub="projects" />
          <ul className="flex min-w-0 flex-1 flex-col gap-0.5">
            {parts.map((p) => (
              <li key={p.key}>
                <button
                  type="button"
                  aria-pressed={active === p.key}
                  className={`flex w-full items-baseline justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs hover:bg-surface-raised ${active !== 'all' && active !== p.key ? 'opacity-50' : ''}`}
                  onClick={() => onPick(active === p.key ? 'all' : (p.key as ProgramKey))}
                >
                  <span className="flex min-w-0 items-center gap-1.5 text-ink-soft">
                    <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: p.color }} aria-hidden />
                    <span className="truncate">{p.label}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-ink">{pct(p.n, list.length)}%</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Tile>
  );
}

/** The places with the most people reached. Pressing one searches for it. */
export function TopPlaces({ list, onPick }: { list: ProgramActivity[]; onPick: (site: string) => void }) {
  const m = new Map<string, ProgramActivity[]>();
  for (const a of list) m.set(a.site, [...(m.get(a.site) ?? []), a]);
  const rows = [...m.entries()].map(([site, l]) => ({ site, n: l.length, people: people(l) })).sort((x, y) => y.people - x.people || y.n - x.n);
  const top = rows.slice(0, 5);
  const max = Math.max(1, ...top.map((r) => r.people));
  return (
    <Tile title="Top locations" icon={MapPin} note={`${formatNumber(rows.length)} in all`}>
      <ul className="flex flex-col gap-1">
        {top.map((r) => (
          <li key={r.site}>
            <button type="button" className="flex w-full flex-col gap-1 rounded-lg px-1 py-1 text-left hover:bg-surface-raised" onClick={() => onPick(r.site)}>
              <span className="flex items-baseline justify-between gap-2 text-xs">
                <span className="truncate font-medium text-ink">{r.site}</span>
                <span className="shrink-0 tabular-nums text-ink-soft">
                  <span className="font-semibold text-ink">{formatNumber(r.people)}</span> people
                </span>
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${pct(r.people, max)}%`, background: 'var(--series-3)' }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Tile>
  );
}

/** The donors who gave the most in this time (administrators and coordinators only). */
export function TopDonorsTile({ list, onPick }: { list: ProgramActivity[]; onPick: (name: string) => void }) {
  const donors = topDonors(list, 'funding').slice(0, 5);
  const max = Math.max(1, ...donors.map((d) => d.funding));
  return (
    <Tile
      title="Top donors"
      icon={HandHeart}
      note={
        <span className="inline-flex items-center gap-1" title="Donations are visible to administrators and coordinators only">
          <Lock className="h-3 w-3" aria-hidden /> Admins &amp; coordinators
        </span>
      }
    >
      {donors.length === 0 ? (
        <p className="text-sm text-muted">No donors recorded in this time.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {donors.map((d) => (
            <li key={d.name}>
              <button type="button" className="flex w-full flex-col gap-1 rounded-lg px-1 py-1 text-left hover:bg-surface-raised" onClick={() => onPick(d.name)}>
                <span className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-ink">{d.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums text-ink">{d.funding ? pesoShort(d.funding) : `${d.activities} projects`}</span>
                </span>
                <span className="h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
                  <span className="block h-full rounded-full" style={{ width: `${pct(d.funding, max)}%`, background: 'var(--series-4)' }} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}
