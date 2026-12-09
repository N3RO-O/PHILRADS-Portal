import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CloudOff, RotateCcw } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { endReason, keepAsked, placeOf, planFor } from '../../pdm/logic';
import type { Answer, Answers, PdmForm } from '../../pdm/types';
import { pdmOutbox } from '../../services';
import type { PdmResponse } from '../../services/pdm/pdmService';
import { BusyLabel } from '../ui/BusyLabel';
import { SuccessTick } from '../ui/SuccessTick';
import { QuestionField } from './QuestionField';

interface Draft {
  id: string;
  answers: Answers;
  step: number;
  startedAt: string;
}

const draftKey = (form: string) => `philrads.pdm.draft.${form}.v1`;
const uuid = () =>
  crypto.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
const fresh = (): Draft => ({ id: uuid(), answers: {}, step: 0, startedAt: new Date().toISOString() });

/** An interview in progress on this phone, if there is one. */
export function readDraft(form: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(form)) ?? 'null') as Draft | null;
    return d && d.id && d.answers && Object.keys(d.answers).length ? d : null;
  } catch {
    return null;
  }
}

/**
 * One interview, a section at a time. Questions appear and disappear with the answers (the form's
 * skip rules); an answer that ends the interview jumps to the finish. Everything typed is kept on
 * this phone as a draft, so closing the app or losing power loses nothing.
 */
export function InterviewRunner({ form, onDone }: { form: PdmForm; onDone: () => void }) {
  const { profile } = useAuth();
  const online = useOnlineStatus();
  const [draft, setDraft] = useState<Draft>(() => readDraft(form.id) ?? fresh());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<{ sentNow: boolean } | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const plan = useMemo(() => planFor(form, draft.answers), [form, draft.answers]);
  const last = plan.steps.length - 1;
  const step = Math.min(draft.step, last);
  const current = plan.steps[step];

  // Kept on this phone as the enumerator goes.
  useEffect(() => {
    if (finished) return;
    try {
      if (Object.keys(draft.answers).length) localStorage.setItem(draftKey(form.id), JSON.stringify(draft));
      else localStorage.removeItem(draftKey(form.id));
    } catch {
      /* storage full or blocked: the interview still works, it just isn't kept */
    }
  }, [draft, form.id, finished]);

  const set = (id: string, v: Answer | undefined) =>
    setDraft((d) => {
      const answers = { ...d.answers };
      if (v === undefined) delete answers[id];
      else answers[id] = v;
      return { ...d, answers };
    });

  const go = (n: number) => {
    setDraft((d) => ({ ...d, step: Math.max(0, Math.min(n, last)) }));
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  const startOver = () => {
    if (Object.keys(draft.answers).length && !window.confirm('Start this interview over? The answers so far will be cleared.')) return;
    setDraft(fresh());
    setFinished(null);
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    const answers = keepAsked(form, draft.answers);
    const response: PdmResponse = {
      id: draft.id,
      form: form.id,
      formVersion: form.version,
      answers,
      place: placeOf(form, answers),
      endedEarly: endReason(form, answers),
      interviewedAt: new Date().toISOString(),
      enumeratorId: profile?.id ?? null,
      enumeratorName: profile?.fullName || profile?.displayName || '',
    };
    try {
      await pdmOutbox.submit(response);
      try {
        localStorage.removeItem(draftKey(form.id));
      } catch {
        /* nothing kept */
      }
      // Give a quick send a moment, to say "Sent" rather than "Waiting" when there's signal.
      await new Promise((r) => setTimeout(r, online ? 900 : 0));
      setFinished({ sentNow: !pdmOutbox.pending().some((p) => p.response.id === response.id) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The interview could not be kept on this phone.');
    } finally {
      setBusy(false);
    }
  };

  if (finished) {
    return (
      <div className="card flex flex-col items-center gap-4 py-8 text-center">
        <SuccessTick className="h-14 w-14" />
        <div className="flex max-w-md flex-col gap-2">
          <h2 className="text-lg font-semibold text-ink">{finished.sentNow ? 'Interview sent' : 'Interview saved on this phone'}</h2>
          <p className="text-sm text-ink-soft">
            {finished.sentNow ? 'It’s in the PDM results.' : 'It will be sent by itself when there’s signal. Keep the portal open on this phone now and then until it goes.'}
          </p>
        </div>
        <blockquote className="max-w-md rounded-xl bg-surface-sunken px-4 py-3 text-left text-sm italic text-ink-soft">{form.thanks}</blockquote>
        <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
          <button type="button" className="btn-primary flex-1" onClick={() => (setDraft(fresh()), setFinished(null))}>
            Start another interview
          </button>
          <button type="button" className="btn-ghost flex-1" onClick={onDone}>
            Back to PDM
          </button>
        </div>
      </div>
    );
  }

  const endsHere = !!plan.endedBy && current.questions.some((q) => q.id === plan.endedBy?.id);
  const isLast = step === last;

  return (
    <div ref={top} className="flex scroll-mt-24 flex-col gap-4">
      <header className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <button type="button" className="icon-btn -ml-2" onClick={onDone} aria-label="Back to PDM (the interview is kept)">
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold leading-snug text-ink">{form.title}</h2>
            <p className="text-xs text-ink-soft">
              Part {step + 1} of {plan.steps.length}: {current.section.title}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={startOver} aria-label="Start this interview over" title="Start over">
            <RotateCcw className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-valuemin={1} aria-valuemax={plan.steps.length} aria-valuenow={step + 1} aria-label="Interview progress">
          <div className="h-full rounded-full bg-burgundy-500 transition-[width] duration-300" style={{ width: `${((step + 1) / plan.steps.length) * 100}%` }} />
        </div>
        {!online && (
          <p className="flex items-center gap-2 rounded-xl bg-surface-sunken px-3.5 py-2.5 text-xs text-ink-soft">
            <CloudOff className="h-4 w-4 shrink-0" aria-hidden /> No signal. Keep going: the interview is kept on this phone and sent later.
          </p>
        )}
      </header>

      <section className="card flex flex-col gap-6" aria-label={current.section.title}>
        <h3 className="text-base font-semibold text-ink">{current.section.title}</h3>
        {current.section.intro && (
          <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto rounded-xl bg-surface-sunken px-4 py-3 text-sm leading-relaxed text-ink-soft">
            {current.section.intro.map((p, i) => (
              <p key={i}>{i === 0 && form.id === 'shelter' && profile ? p.replace('[your name]', profile.fullName || profile.displayName) : p}</p>
            ))}
          </div>
        )}
        {current.questions.map((q) => (
          <QuestionField key={q.id} q={q} answers={draft.answers} set={set} ends={plan.endedBy?.id === q.id} />
        ))}
      </section>

      {error && (
        <p role="alert" className="text-sm text-status-out">
          {error}
        </p>
      )}

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-30 flex gap-2 rounded-2xl border border-line bg-surface-raised p-2 shadow-2xl shadow-black/50">
        <button type="button" className="btn-ghost flex-1" onClick={() => go(step - 1)} disabled={step === 0 || busy}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </button>
        {isLast ? (
          <button type="button" className="btn-primary flex-[2]" onClick={() => void finish()} disabled={busy}>
            <BusyLabel busy={busy} busyText="Saving…">
              {endsHere || plan.endedBy ? 'End interview' : 'Finish interview'}
            </BusyLabel>
          </button>
        ) : (
          <button type="button" className="btn-primary flex-[2]" onClick={() => go(step + 1)}>
            Next <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
