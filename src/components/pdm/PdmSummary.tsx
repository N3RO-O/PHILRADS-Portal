import { useState } from 'react';
import { answered, otherKey, questionTitle } from '../../pdm/logic';
import type { PdmForm, Question } from '../../pdm/types';
import type { PdmResponse } from '../../services/pdm/pdmService';
import { formatNumber } from '../../lib/format';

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
        <ul className="flex flex-col gap-2.5">
          {q.choices.map((c) => (
            <Bar
              key={c.value}
              label={c.label}
              tl={c.tl}
              n={asked.filter((r) => {
                const v = r.answers[q.id];
                return v === c.value || (Array.isArray(v) && v.includes(c.value));
              }).length}
              of={n}
            />
          ))}
        </ul>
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

/** Counts and percentages for every question of one form. Percentages are of those who answered it. */
export function PdmSummary({ form, rows }: { form: PdmForm; rows: PdmResponse[] }) {
  const ended = rows.filter((r) => r.endedEarly);
  const reasons = new Map<string, number>();
  for (const r of ended) reasons.set(r.endedEarly!, (reasons.get(r.endedEarly!) ?? 0) + 1);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="tile px-4 py-3">
          <p className="text-2xl font-semibold tabular-nums text-ink">{formatNumber(rows.length)}</p>
          <p className="text-xs text-ink-soft">Interviews</p>
        </div>
        <div className="tile px-4 py-3">
          <p className="text-2xl font-semibold tabular-nums text-ink">{formatNumber(rows.length - ended.length)}</p>
          <p className="text-xs text-ink-soft">Completed</p>
        </div>
        <div className="tile col-span-2 px-4 py-3 sm:col-span-1">
          <p className="text-2xl font-semibold tabular-nums text-ink">{formatNumber(ended.length)}</p>
          <p className="text-xs text-ink-soft">{ended.length ? [...reasons].map(([k, v]) => `${k}: ${v}`).join(', ') : 'Ended early'}</p>
        </div>
      </div>
      {form.sections
        .filter((s) => s.id !== 'consent')
        .map((s) => (
          <details key={s.id} className="card group" open={s.id !== 'wgq'}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold text-ink">
              {s.title}
              <span className="text-xs font-normal text-muted group-open:hidden">Show</span>
            </summary>
            <div className="mt-4 flex flex-col gap-4">
              {s.questions.map((q) => (
                <QuestionSummary key={q.id} q={q} rows={rows} />
              ))}
            </div>
          </details>
        ))}
    </div>
  );
}
