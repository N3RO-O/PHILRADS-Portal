import { useState } from 'react';
import { ChevronRight, MapPin, MessageSquareText, UsersRound } from 'lucide-react';
import { formatNumber } from '../../lib/format';
import { countAnswers, type AnswerCount } from '../../pdm/counts';
import { HIGHLIGHTS, type Highlight } from '../../pdm/highlights';
import type { InterviewGroup } from '../../pdm/places';
import type { PdmForm, Question, Section } from '../../pdm/types';
import type { PdmResponse } from '../../services/pdm/pdmService';
import { MonthChart, type MonthCount } from './MonthChart';

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
/**
 * One colour fading to grey for the answers of a question, strongest (the first answer) first: an
 * ordered scale reads as one, and each step stays visible on the dark and the light theme.
 */
const MIX = [100, 62, 30, 0];
const shade = (i: number, count: number) => {
  // Spread the steps over the answers there are: two answers get the ends, five get every step.
  const t = count <= 1 ? 0 : (i / (count - 1)) * (MIX.length - 1);
  const lo = Math.floor(t);
  const hi = Math.min(lo + 1, MIX.length - 1);
  const p = Math.round(MIX[lo] + (MIX[hi] - MIX[lo]) * (t - lo));
  return { background: `color-mix(in oklab, var(--series-1) ${p}%, rgb(var(--ink-mute)))` };
};

interface Found {
  h: Highlight;
  q: Question;
  section: Section;
  items: AnswerCount[];
  of: number;
}

function find(form: PdmForm, rows: PdmResponse[], h: Highlight): Found | null {
  const section = form.sections.find((s) => s.questions.some((q) => q.id === h.id));
  const q = section?.questions.find((x) => x.id === h.id);
  if (!section || !q) return null;
  return { h, q, section, ...countAnswers(q, rows) };
}

function Card({ title, icon: Icon, note, children }: { title: string; icon: typeof MapPin; note?: string; children: React.ReactNode }) {
  return (
    <section className="tile flex flex-col gap-4 p-4 sm:p-5" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="flex items-center gap-2 text-base font-semibold text-ink">
          <Icon className="h-4 w-4 text-ink-soft" aria-hidden /> {title}
        </h3>
        {note && <span className="text-xs text-muted">{note}</span>}
      </div>
      {children}
    </section>
  );
}

/** Horizontal bars in one colour, the biggest answer in full colour. */
function Bars({ f }: { f: Found }) {
  const multi = f.q.kind === 'multi';
  const list = (multi ? [...f.items].sort((a, b) => b.n - a.n) : f.items).filter((it) => it.n > 0 || !multi);
  const top = Math.max(...list.map((it) => it.n));
  return (
    <ul className="flex flex-col gap-2.5">
      {list.map((it) => (
        <li key={it.key} className="grid grid-cols-[minmax(0,9rem)_1fr_2.75rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr_3rem]">
          <span className="truncate text-ink-soft" title={it.label}>
            {it.label}
          </span>
          <span className="h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
            <span className="block h-full rounded-full" style={{ width: `${pct(it.n, f.of)}%`, background: 'var(--series-1)', opacity: it.n === top ? 1 : 0.45 }} />
          </span>
          <span className={`text-right tabular-nums ${it.n === top ? 'font-semibold text-ink' : 'text-ink-soft'}`}>{pct(it.n, f.of)}%</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Who was interviewed, like an audience page: the split by sex as two big numbers over one bar, then
 * one detail at a time (age, household size, vulnerable groups) as bars, picked with the tabs.
 */
function Who({ found, onOpen }: { found: Found[]; onOpen: (id: string) => void }) {
  const [sex, ...rest] = found;
  const [tab, setTab] = useState(0);
  const cur = rest[Math.min(tab, rest.length - 1)];
  const split = sex ? sex.items.filter((it) => it.n > 0) : [];
  const COLORS = ['var(--series-1)', 'var(--series-3)', 'var(--series-4)'];
  return (
    <Card title="Who we interviewed" icon={UsersRound} note={sex ? `${formatNumber(sex.of)} answered` : undefined}>
      {sex && split.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
            {split.map((it, i) => (
              <p key={it.key} className="flex flex-col">
                <span className="font-display text-3xl tabular-nums leading-none tracking-wide" style={{ color: COLORS[i % COLORS.length] }}>
                  {pct(it.n, sex.of)}%
                </span>
                <span className="mt-1 text-xs text-ink-soft">{it.label}</span>
              </p>
            ))}
          </div>
          <span className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {split.map((it, i) => (
              <span key={it.key} style={{ width: `${pct(it.n, sex.of)}%`, background: COLORS[i % COLORS.length] }} />
            ))}
          </span>
        </div>
      )}
      {cur && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface p-1 [scrollbar-width:none]" role="tablist" aria-label="Detail">
            {rest.map((f, i) => (
              <button
                key={f.h.id}
                type="button"
                role="tab"
                aria-selected={f === cur}
                className={`flex-1 shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${f === cur ? 'bg-surface-raised text-ink shadow' : 'text-ink-soft hover:text-ink'}`}
                onClick={() => setTab(i)}
              >
                {f.h.title}
              </button>
            ))}
          </div>
          <Bars f={cur} />
          <p className="flex items-center justify-between gap-2 text-xs text-muted">
            <span>
              {formatNumber(cur.of)} answered{cur.q.kind === 'multi' ? ' · could pick several' : ''}
            </span>
            <button type="button" className="link" onClick={() => onOpen(cur.section.id)}>
              Every question in {cur.section.short ?? cur.section.title} <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          </p>
        </div>
      )}
    </Card>
  );
}

/** One answer per row: the most common answer in big type, and one bar split into every answer. */
function Said({ found, onOpen }: { found: Found[]; onOpen: (id: string) => void }) {
  return (
    <Card title="What they told us" icon={MessageSquareText}>
      <ul className="flex flex-col divide-y divide-line">
        {found.map((f) => {
          const top = [...f.items].sort((a, b) => b.n - a.n)[0];
          return (
            <li key={f.h.id}>
              <button type="button" className="group flex w-full flex-col gap-2 py-3.5 text-left first:pt-0" onClick={() => onOpen(f.section.id)}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-ink">{f.h.title}</span>
                  {top && f.of > 0 && (
                    <span className="shrink-0 text-right">
                      <span className="font-display text-xl tabular-nums tracking-wide text-ink">{pct(top.n, f.of)}%</span>
                      <span className="ml-1.5 text-xs text-ink-soft">{top.label}</span>
                    </span>
                  )}
                </span>
                {f.of > 0 ? (
                  <>
                    <span className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                      {f.items.map((it, i) => (it.n ? <span key={it.key} style={{ width: `${pct(it.n, f.of)}%`, ...shade(i, f.items.length) }} /> : null))}
                    </span>
                    <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
                      {f.items.map((it, i) => (
                        <span key={it.key} className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-sm" style={shade(i, f.items.length)} aria-hidden />
                          {it.label} <span className="tabular-nums text-muted">{pct(it.n, f.of)}%</span>
                        </span>
                      ))}
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-muted">No answers yet</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** The barangays with the most interviews; pressing one shows only that barangay. */
function TopPlaces({ groups, onPick }: { groups: InterviewGroup[]; onPick: (key: string) => void }) {
  const top = groups.slice(0, 6);
  const max = Math.max(1, ...top.map((g) => g.rows.length));
  return (
    <Card title="Top barangays" icon={MapPin} note={`${formatNumber(groups.length)} in all`}>
      <ul className="flex flex-col gap-1">
        {top.map((g, i) => (
          <li key={g.key}>
            <button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-1 py-1 text-left text-sm hover:bg-surface-raised" onClick={() => onPick(g.key)}>
              <span className="truncate text-ink-soft">{g.label}</span>
              <span className={`tabular-nums ${i === 0 ? 'font-semibold text-ink' : 'text-ink-soft'}`}>{formatNumber(g.rows.length)}</span>
              <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${pct(g.rows.length, max)}%`, background: 'var(--series-1)', opacity: i === 0 ? 1 : 0.45 }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * The results at a glance, like an insights page: who was interviewed, what they said about the help,
 * and when and where. Bars in one colour, the biggest figure in big type; each row opens its part.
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
  const who = h.who.map((x) => find(form, rows, x)).filter((f): f is Found => !!f);
  const said = h.said.map((x) => find(form, rows, x)).filter((f): f is Found => !!f);
  const places = !!byPlace && byPlace.length > 1;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Who found={who} onOpen={onSection} />
        <Said found={said} onOpen={onSection} />
      </div>
      {(byMonth || places) && (
        <div className={`grid grid-cols-1 gap-3 ${places && byMonth ? 'lg:grid-cols-[2fr_1fr]' : ''}`}>
          {byMonth && (
            <div className="tile p-4 sm:p-5">
              <MonthChart {...byMonth} />
            </div>
          )}
          {places && <TopPlaces groups={byPlace} onPick={onPlace} />}
        </div>
      )}
    </div>
  );
}
