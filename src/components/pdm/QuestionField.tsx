import { Check } from 'lucide-react';
import { otherKey } from '../../pdm/logic';
import type { Answer, Answers, Choice, Question } from '../../pdm/types';
import { PlacePicker } from './PlacePicker';

/** English first, the Filipino wording under it. */
function Wording({ label, tl, strong = false }: { label: string; tl?: string; strong?: boolean }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={`block leading-snug ${strong ? 'font-semibold text-ink' : 'text-ink'}`}>{label}</span>
      {tl && <span className="mt-0.5 block text-xs italic leading-snug text-ink-soft">{tl}</span>}
    </span>
  );
}

/** One choice as a full-width row: easy to hit with a thumb, the whole row presses. */
function ChoiceRow({ c, on, round, onPress }: { c: Choice; on: boolean; round: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      role={round ? 'radio' : 'checkbox'}
      aria-checked={on}
      onClick={onPress}
      className={`flex min-h-12 w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
        on ? 'border-burgundy-400 bg-burgundy-500/10' : 'border-line hover:border-ink-mute'
      }`}
    >
      <span
        aria-hidden
        className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center border-2 ${round ? 'rounded-full' : 'rounded-md'} ${on ? 'border-burgundy-500 bg-burgundy-500 text-cloud' : 'border-ink-mute'}`}
      >
        {on && (round ? <span className="h-2 w-2 rounded-full bg-cloud" /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />)}
      </span>
      <Wording label={c.label} tl={c.tl} />
    </button>
  );
}

/** A question and its answer field. */
export function QuestionField({ q, answers, set, ends }: { q: Question; answers: Answers; set: (id: string, v: Answer | undefined) => void; ends: boolean }) {
  const v = answers[q.id];
  const labelId = `pdm-q-${q.id}`;
  const otherPicked =
    (q.kind === 'single' || q.kind === 'multi') && q.choices.some((c) => c.other && (v === c.value || (Array.isArray(v) && v.includes(c.value))));

  return (
    <fieldset className="flex flex-col gap-3" aria-labelledby={labelId}>
      <div id={labelId} className="flex items-start gap-2.5">
        {q.no && <span className="mt-px grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-surface-sunken px-1 text-xs font-bold tabular-nums text-ink-soft">{q.no}</span>}
        <span className="min-w-0 flex-1 text-[0.9375rem]">
          <Wording label={q.label} tl={q.tl} strong />
          {q.hint && <span className="mt-1 block text-xs text-muted">{q.hint}</span>}
        </span>
      </div>

      {q.kind === 'single' && (
        <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-2">
          {q.choices.map((c) => (
            // Pressing the picked answer again clears it (the respondent may prefer not to answer).
            <ChoiceRow key={c.value} c={c} round on={v === c.value} onPress={() => set(q.id, v === c.value ? undefined : c.value)} />
          ))}
        </div>
      )}

      {q.kind === 'multi' && (
        <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
          {q.choices.map((c) => {
            const list = Array.isArray(v) ? v : [];
            const on = list.includes(c.value);
            const press = () => {
              let next = on ? list.filter((x) => x !== c.value) : [...list, c.value];
              // "None" stands alone: ticking it clears the rest, ticking anything else clears it.
              if (!on && c.none) next = [c.value];
              else if (!on) next = next.filter((x) => !q.choices.find((y) => y.value === x)?.none);
              set(q.id, next.length ? next : undefined);
            };
            return <ChoiceRow key={c.value} c={c} round={false} on={on} onPress={press} />;
          })}
        </div>
      )}

      {otherPicked && (
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-soft">
          Please specify
          <input className="field font-normal" value={(answers[otherKey(q)] as string) ?? ''} onChange={(e) => set(otherKey(q), e.target.value || undefined)} maxLength={300} />
        </label>
      )}

      {q.kind === 'text' &&
        (q.long ? (
          <textarea
            className="field min-h-24"
            aria-labelledby={labelId}
            value={(v as string) ?? ''}
            onChange={(e) => set(q.id, e.target.value || undefined)}
            maxLength={2000}
            placeholder={q.placeholder}
          />
        ) : (
          <input className="field" aria-labelledby={labelId} value={(v as string) ?? ''} onChange={(e) => set(q.id, e.target.value || undefined)} maxLength={200} placeholder={q.placeholder} />
        ))}

      {q.kind === 'place' && <PlacePicker q={q} answers={answers} set={set} />}

      {q.kind === 'grid' && (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {q.rows.map((r) => {
            const rows = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, string>;
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5">
                <span className="min-w-[9rem] flex-1 text-sm text-ink">{r.label}</span>
                <span className="flex gap-1.5" role="radiogroup" aria-label={r.label}>
                  {q.cols.map((c) => {
                    const on = rows[r.id] === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-pressed={on}
                        className="chip min-h-10"
                        onClick={() => {
                          const next = { ...rows };
                          if (on) delete next[r.id];
                          else next[r.id] = c.value;
                          set(q.id, Object.keys(next).length ? next : undefined);
                        }}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {ends && (
        <p role="status" className="rounded-xl bg-status-out/10 px-3.5 py-2.5 text-sm font-semibold text-status-out">
          This answer ends the interview.
        </p>
      )}
    </fieldset>
  );
}
