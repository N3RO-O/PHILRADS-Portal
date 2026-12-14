import { ChevronRight, MapPin } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatNumber } from '../../lib/format';
import { countAnswers } from '../../pdm/counts';
import { HIGHLIGHTS, type Highlight } from '../../pdm/highlights';
import type { InterviewGroup } from '../../pdm/places';
import type { PdmForm } from '../../pdm/types';
import type { PdmResponse } from '../../services/pdm/pdmService';
import { MonthChart, type MonthCount } from './MonthChart';

const series = (i: number) => `var(--series-${(i % 8) + 1})`;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** A small ring: the shares of one answer each. */
function Ring({ items, of }: { items: { label: string; n: number }[]; of: number }) {
  const R = 40;
  const r = 25;
  let a = 0;
  const pt = (t: number, rad: number) => `${(Math.sin(t) * rad).toFixed(2)} ${(-Math.cos(t) * rad).toFixed(2)}`;
  return (
    <svg viewBox="-42 -42 84 84" className="h-24 w-24 shrink-0" aria-hidden>
      {items.map((it, i) => {
        if (!it.n) return null;
        const a0 = a;
        a += (it.n / of) * Math.PI * 2;
        const a1 = a;
        if (a1 - a0 >= Math.PI * 2 - 1e-6)
          return <circle key={i} r={(R + r) / 2} fill="none" stroke={series(i)} strokeWidth={R - r} />;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        return (
          <path
            key={i}
            d={`M ${pt(a0, R)} A ${R} ${R} 0 ${large} 1 ${pt(a1, R)} L ${pt(a1, r)} A ${r} ${r} 0 ${large} 0 ${pt(a0, r)} Z`}
            fill={series(i)}
            stroke="rgb(var(--surface-sunken))"
            strokeWidth={1.5}
          >
            <title>{`${it.label}: ${formatNumber(it.n)} (${pct(it.n, of)}%)`}</title>
          </path>
        );
      })}
    </svg>
  );
}

/**
 * One question as a tile: its most common answer in big type, and a small chart of all of them
 * (a ring for one answer each, bars when people could pick several). Pressing it opens its part
 * of the form with every question.
 */
function HighlightTile({ h, form, rows, onOpen }: { h: Highlight; form: PdmForm; rows: PdmResponse[]; onOpen: (section: string) => void }) {
  const section = form.sections.find((s) => s.questions.some((q) => q.id === h.id));
  const q = section?.questions.find((x) => x.id === h.id);
  if (!section || !q) return null;
  const { items, of } = countAnswers(q, rows);
  const multi = q.kind === 'multi';
  const ranked = items.map((it, i) => ({ ...it, i })).filter((it) => it.n > 0);
  const top = [...ranked].sort((x, y) => y.n - x.n)[0];
  const ring = !multi && items.length <= 6;
  const list = ring ? ranked : [...ranked].sort((x, y) => y.n - x.n).slice(0, 4);
  return (
    <button
      type="button"
      onClick={() => onOpen(section.id)}
      className="tile group flex h-full flex-col gap-3 p-4 text-left transition hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uplift"
      aria-label={`${h.title}: ${top ? `${top.label} ${pct(top.n, of)}%` : 'no answers yet'}. Open ${section.short ?? section.title}.`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold leading-snug text-ink">{h.title}</span>
        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
      </span>
      {!top ? (
        <span className="text-sm text-muted">No answers yet</span>
      ) : (
        <>
          <span className="flex items-baseline gap-2">
            <span className="font-display text-3xl tabular-nums leading-none tracking-wide" style={{ color: series(top.i) }}>
              {pct(top.n, of)}%
            </span>
            <span className="min-w-0 text-sm leading-snug text-ink-soft">{multi ? `have ${top.label.charAt(0).toLowerCase()}${top.label.slice(1)}` : top.label}</span>
          </span>
          <span className="flex items-center gap-4">
            {ring && <Ring items={items} of={of} />}
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              {list.map((it) => (
                <span key={it.key} className="flex flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5 text-ink-soft">
                      <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: series(it.i) }} aria-hidden />
                      <span className="truncate">{it.label}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-ink">{pct(it.n, of)}%</span>
                  </span>
                  {!ring && (
                    <span className="h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
                      <span className="block h-full rounded-full" style={{ width: `${pct(it.n, of)}%`, background: series(it.i) }} />
                    </span>
                  )}
                </span>
              ))}
            </span>
          </span>
          <span className="mt-auto text-[0.6875rem] text-muted">
            {formatNumber(of)} answered{multi ? ' · could pick several' : ''}
          </span>
        </>
      )}
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

/** The barangays with the most interviews, as bars; pressing one shows only that barangay. */
function TopPlaces({ groups, onPick }: { groups: InterviewGroup[]; onPick: (key: string) => void }) {
  const top = groups.slice(0, 6);
  const max = Math.max(1, ...top.map((g) => g.rows.length));
  return (
    <div className="tile flex h-full flex-col gap-2 p-4">
      <p className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
        <span className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-ink-soft" aria-hidden /> Top barangays
        </span>
        <span className="text-xs font-normal text-muted">{formatNumber(groups.length)} in all</span>
      </p>
      <ul className="flex flex-col">
        {top.map((g) => (
          <li key={g.key}>
            <button type="button" className="group flex w-full flex-col gap-1 rounded-lg px-1 py-1.5 text-left hover:bg-surface-raised" onClick={() => onPick(g.key)}>
              <span className="flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate font-medium text-ink">{g.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-ink">{formatNumber(g.rows.length)}</span>
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
                <span className="block h-full rounded-full bg-burgundy-500" style={{ width: `${pct(g.rows.length, max)}%` }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The results at a glance, as tiles: who was interviewed, what they said about the help, and when
 * and where. Each tile opens its part of the form for every question.
 */
export function PdmOverview({
  form,
  rows,
  onSection,
  byPlace,
  onPlace,
  byMonth,
}: {
  form: PdmForm;
  rows: PdmResponse[];
  onSection: (id: string) => void;
  byPlace: InterviewGroup[] | null;
  onPlace: (key: string) => void;
  byMonth?: { months: MonthCount[]; inFilter: (key: string) => boolean; onPick: (key: string) => void };
}) {
  const h = HIGHLIGHTS[form.id];
  const tiles = (list: Highlight[]) => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {list.map((x) => (
        <HighlightTile key={x.id} h={x} form={form} rows={rows} onOpen={onSection} />
      ))}
    </div>
  );
  const places = byPlace && byPlace.length > 1;
  return (
    <div className="flex flex-col gap-6">
      <Group title="Who we interviewed">{tiles(h.who)}</Group>
      <Group title="What they told us">{tiles(h.said)}</Group>
      {(byMonth || places) && (
        <Group title="When and where">
          <div className={`grid grid-cols-1 gap-3 ${places && byMonth ? 'lg:grid-cols-3' : ''}`}>
            {byMonth && (
              <div className={`tile p-4 ${places ? 'lg:col-span-2' : ''}`}>
                <MonthChart {...byMonth} />
              </div>
            )}
            {places && <TopPlaces groups={byPlace} onPick={onPlace} />}
          </div>
        </Group>
      )}
    </div>
  );
}
