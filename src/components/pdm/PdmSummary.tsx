import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import type { InterviewGroup } from '../../pdm/places';
import { answered, otherKey, questionTitle } from '../../pdm/logic';
import type { PdmForm, Question } from '../../pdm/types';
import type { PdmResponse } from '../../services/pdm/pdmService';
import { formatNumber } from '../../lib/format';
import { ChoiceChart } from './ChoiceChart';
import { MonthChart, type MonthCount } from './MonthChart';

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** A count and a bar: "12 · 80%". */
function Bar({ label, tl, n, of }: { label: string; tl?: string; n: number; of: number }) {
  const p = pct(n, of);
  return (
    <li className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 text-ink">
          {label}
          {tl && <span className="ml-1.5 text-xs italic text-muted">{tl}</span>}
        </span>
        <span className="shrink-0 tabular-nums text-ink-soft">
          {formatNumber(n)} <span className="text-xs text-muted">({p}%)</span>
        </span>
      </span>
      <span className="h-2 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
        <span className="block h-full rounded-full bg-burgundy-500" style={{ width: `${p}%` }} />
      </span>
    </li>
  );
}

/** Typed answers: the first few, and the rest on request. */
function Texts({ q, rows }: { q: Question; rows: PdmResponse[] }) {
  const [all, setAll] = useState(false);
  const texts = rows.map((r) => r.answers[q.id]).filter((v): v is string => typeof v === 'string' && v.trim() !== '');
  if (!texts.length) return <p className="text-sm text-muted">No answers yet.</p>;
  const shown = all ? texts : texts.slice(0, 3);
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1.5">
        {shown.map((t, i) => (
          <li key={i} className="rounded-lg bg-surface-sunken px-3 py-2 text-sm text-ink-soft">
            {t}
          </li>
        ))}
      </ul>
      {texts.length > 3 && (
        <button type="button" className="link self-start" onClick={() => setAll((x) => !x)}>
          {all ? 'Show fewer' : `Show all ${formatNumber(texts.length)}`}
        </button>
      )}
    </div>
  );
}

function QuestionSummary({ q, rows }: { q: Question; rows: PdmResponse[] }) {
  const asked = rows.filter((r) => answered(r.answers[q.id]));
  const n = asked.length;
  let body: React.ReactNode;
  if (q.kind === 'single' || q.kind === 'multi') {
    const others = asked.map((r) => r.answers[otherKey(q)]).filter((v): v is string => typeof v === 'string' && !!v);
    body = (
      <>
        <ChoiceChart
          multi={q.kind === 'multi'}
          of={n}
          items={q.choices.map((c) => ({
            key: c.value,
            label: c.label,
            tl: c.tl,
            n: asked.filter((r) => {
              const v = r.answers[q.id];
              return v === c.value || (Array.isArray(v) && v.includes(c.value));
            }).length,
          }))}
        />
        {others.length > 0 && <p className="text-xs text-ink-soft">Others: {others.join('; ')}</p>}
      </>
    );
  } else if (q.kind === 'grid') {
    body = (
      <ul className="flex flex-col gap-2.5">
        {q.rows.map((row) => {
          const got = asked.filter((r) => (r.answers[q.id] as Record<string, string>)[row.id] === q.cols[0].value).length;
          const answeredRow = asked.filter((r) => (r.answers[q.id] as Record<string, string>)[row.id]).length;
          return <Bar key={row.id} label={`${row.label}: ${q.cols[0].label.toLowerCase()}`} n={got} of={answeredRow} />;
        })}
      </ul>
    );
  } else {
    body = <Texts q={q} rows={asked} />;
  }
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-4 first:border-0 first:pt-0">
      <h4 className="text-sm font-semibold leading-snug text-ink">
        {questionTitle(q)}
        <span className="ml-2 text-xs font-normal text-muted">{formatNumber(n)} answered</span>
      </h4>
      {body}
    </section>
  );
}

/** Barangays or days, each with how many were interviewed; pressing one narrows the results to it. */
function GroupCounts({ title, icon: Icon, groups, onPick }: { title: string; icon: typeof MapPin; groups: InterviewGroup[]; onPick: (key: string) => void }) {
  const max = Math.max(...groups.map((g) => g.rows.length));
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Icon className="h-4 w-4 text-ink-soft" aria-hidden /> {title}
      </h3>
      <ul className="flex flex-col gap-1">
        {groups.map((g) => {
          const ended = g.rows.filter((r) => r.endedEarly).length;
          return (
            <li key={g.key}>
              <button type="button" className="tap group flex w-full flex-col gap-1.5 rounded-lg px-3 py-2.5 text-left transition hover:bg-surface-raised" onClick={() => onPick(g.key)}>
                <span className="flex w-full items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{g.label}</span>
                  <span className="shrink-0 text-sm tabular-nums text-ink">
                    <span className="font-semibold">{formatNumber(g.rows.length)}</span> <span className="text-xs text-ink-soft">interviewed</span>
                  </span>
                </span>
                <span className="flex w-full items-center gap-3">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
                    <span className="block h-full rounded-full bg-burgundy-500" style={{ width: `${pct(g.rows.length, max)}%` }} />
                  </span>
                  <span className="shrink-0 text-[0.6875rem] text-muted">{ended ? `${formatNumber(ended)} ended early` : 'all completed'}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The summary of one form's interviews: an overview (by barangay, by date and the parts of the form),
 * then one part at a time with counts and percentages for each question. Percentages are of those
 * who answered that question.
 */
export function PdmSummary({
  form,
  rows,
  section,
  onSection,
  byPlace,
  byDay,
  onPlace,
  onDay,
  byMonth,
}: {
  form: PdmForm;
  rows: PdmResponse[];
  section: string;
  onSection: (id: string) => void;
  /** Shown in the overview when no barangay is picked. */
  byPlace: InterviewGroup[] | null;
  /** Shown in the overview when no date is picked. */
  byDay: InterviewGroup[] | null;
  onPlace: (key: string) => void;
  onDay: (key: string) => void;
  /** Interviews per month, all time (the barangay filter applies, the time filter only highlights). */
  byMonth?: { months: MonthCount[]; inFilter: (key: string) => boolean; onPick: (key: string) => void };
}) {
  const parts = form.sections.filter((s) => s.id !== 'consent');
  const at = parts.findIndex((s) => s.id === section);
  const current = at >= 0 ? parts[at] : null;
  const tabs = [{ id: 'overview', label: 'Overview' }, ...parts.map((s) => ({ id: s.id, label: s.short ?? s.title }))];
  const nav = useRef<HTMLElement>(null);
  // Keep the part you're on in view in the row of parts.
  useEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && nav.current) nav.current.scrollTo({ left: el.offsetLeft - (nav.current.clientWidth - el.clientWidth) / 2, behavior: 'smooth' });
  }, [section]);
  const go = (id: string) => {
    onSection(id);
    document.getElementById('pdm-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const prev = at >= 0 ? (at === 0 ? tabs[0] : tabs[at]) : null;
  const next = at < parts.length - 1 ? tabs[at + 2] : null;
  return (
    <div id="pdm-summary" className="flex scroll-mt-36 flex-col gap-4">
      <nav ref={nav} aria-label="Parts of the summary" className="relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {tabs.map((t) => (
          <button key={t.id} type="button" className="chip min-h-9 shrink-0 whitespace-nowrap" aria-pressed={(current?.id ?? 'overview') === t.id} onClick={() => go(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      {!current ? (
        <div className="flex flex-col gap-6">
          {byMonth && <MonthChart {...byMonth} />}
          {byPlace && byPlace.length > 0 && <GroupCounts title="By barangay" icon={MapPin} groups={byPlace} onPick={onPlace} />}
          {byDay && byDay.length > 0 && <GroupCounts title="By date" icon={CalendarDays} groups={byDay} onPick={onDay} />}
          <section className="flex flex-col gap-2" aria-label="Answers by part of the form">
            <h3 className="text-sm font-semibold text-ink">Answers by part of the form</h3>
            <ul className="flex flex-col gap-1">
              {parts.map((s) => (
                <li key={s.id}>
                  <button type="button" className="tap flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-surface-raised" onClick={() => go(s.id)}>
                    <span className="min-w-0 flex-1 text-sm text-ink">{s.title}</span>
                    <span className="shrink-0 text-xs text-muted">{s.questions.length === 1 ? '1 question' : `${s.questions.length} questions`}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <section className="flex flex-col gap-4" aria-labelledby="pdm-part">
          <h3 id="pdm-part" className="text-base font-semibold leading-snug text-ink">
            {current.title}
          </h3>
          {current.questions.map((q) => (
            <QuestionSummary key={q.id} q={q} rows={rows} />
          ))}
        </section>
      )}

      {current && (
        <div className="flex items-stretch gap-2 border-t border-line pt-4">
          {prev && (
            <button type="button" className="btn-ghost min-h-11 flex-1 justify-start px-3 text-left text-sm" onClick={() => go(prev.id)}>
              <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{prev.label}</span>
            </button>
          )}
          {next && (
            <button type="button" className="btn-ghost min-h-11 flex-1 justify-end px-3 text-right text-sm" onClick={() => go(next.id)}>
              <span className="truncate">{next.label}</span> <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
