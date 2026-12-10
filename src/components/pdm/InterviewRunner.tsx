import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CloudOff, RotateCcw, TriangleAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { endReason, keepAsked, placeOf, planFor } from '../../pdm/logic';
import type { Answer, Answers, PdmForm } from '../../pdm/types';
import { pdmOutbox, pdmService } from '../../services';
import { formatDateTime } from '../../lib/format';
import { placeLabel } from '../../pdm/places';
import { draftAsResponse, matchesFor } from '../../pdm/repeats';
import type { PdmResponse } from '../../services/pdm/pdmService';
import { BusyLabel } from '../ui/BusyLabel';
import { SuccessTick } from '../ui/SuccessTick';
import { AnswerSheet, missingCount } from './AnswerSheet';
import { Interviewer } from './Interviewer';
import { QuestionField } from './QuestionField';

interface Draft {
  id: string;
  answers: Answers;
  step: number;
  startedAt: string;
  /** On the check-the-answers page, after the last part. */
  review?: boolean;
}

const draftKey = (form: string) => `philrads.pdm.draft.${form}.v1`;
const uuid = () =>
  crypto.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
const fresh = (): Draft => ({
  id: uuid(),
  answers: {},
  step: 0,
  startedAt: new Date().toISOString(),
});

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
 * skip rules); an answer that ends the interview jumps to the finish. After the last part every
 * answer is shown once more to check before it's sent. A new interview is kept on this phone as a
 * draft, so closing the app or losing power loses nothing.
 *
 * `editing`: correct an interview already finished (sent, or still waiting on this phone), opened on
 * the answers or, with `startPart`, straight on that part's questions.
 */
export function InterviewRunner({
  form,
  onDone,
  editing,
  startPart,
}: {
  form: PdmForm;
  /** Called on leaving; after saving changes (`editing`), with whether they were sent at once. */
  onDone: (saved?: { sentNow: boolean }) => void;
  editing?: PdmResponse;
  startPart?: number;
}) {
  const { profile } = useAuth();
  const online = useOnlineStatus();
  const [draft, setDraft] = useState<Draft>(() =>
    editing
      ? {
          id: editing.id,
          answers: editing.answers,
          step: startPart ?? 0,
          startedAt: editing.interviewedAt,
          review: startPart === undefined,
        }
      : (readDraft(form.id) ?? fresh()),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [finished, setFinished] = useState<{ sentNow: boolean } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  // Interviews already done (sent, or waiting on this phone), to spot the same household twice.
  const [others, setOthers] = useState<PdmResponse[]>([]);
  useEffect(() => {
    if (!draft.review) return;
    let live = true;
    pdmService
      .list()
      .catch(() => [] as PdmResponse[])
      .then((sent) => {
        const waiting = pdmOutbox.pending().map((p) => p.response);
        if (live) setOthers([...waiting, ...sent.filter((x) => !waiting.some((w) => w.id === x.id))]);
      });
    return () => {
      live = false;
    };
  }, [draft.review]);

  const plan = useMemo(() => planFor(form, draft.answers), [form, draft.answers]);
  const last = plan.steps.length - 1;
  const step = Math.min(draft.step, last);
  const current = plan.steps[step];
  const changed = !!editing && JSON.stringify(keepAsked(form, draft.answers)) !== JSON.stringify(editing.answers);

  // A new interview is kept on this phone as the enumerator goes. (Corrections aren't: leaving asks first.)
  useEffect(() => {
    if (finished || editing) return;
    try {
      if (Object.keys(draft.answers).length) localStorage.setItem(draftKey(form.id), JSON.stringify(draft));
      else localStorage.removeItem(draftKey(form.id));
    } catch {
      /* storage full or blocked: the interview still works, it just isn't kept */
    }
  }, [draft, form.id, finished, editing]);

  const set = (id: string, v: Answer | undefined) =>
    setDraft((d) => {
      const answers = { ...d.answers };
      if (v === undefined) delete answers[id];
      else answers[id] = v;
      return { ...d, answers };
    });

  const toTop = () => requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  const go = (n: number) => {
    setDraft((d) => ({
      ...d,
      review: false,
      step: Math.max(0, Math.min(n, last)),
    }));
    toTop();
  };
  const review = () => {
    setDraft((d) => ({ ...d, review: true }));
    setChecked(false);
    toTop();
  };

  const leave = () => {
    if (editing && changed && !window.confirm('Leave without saving your changes?')) return;
    onDone();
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
    const response: PdmResponse = editing
      ? {
          ...editing,
          formVersion: form.version,
          answers,
          place: placeOf(form, answers),
          endedEarly: endReason(form, answers),
          editedByName: profile?.fullName || profile?.displayName || null,
        }
      : {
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
      await pdmOutbox.submit(response, { edit: !!editing });
      if (!editing) {
        try {
          localStorage.removeItem(draftKey(form.id));
        } catch {
          /* nothing kept */
        }
      }
      // Give a quick send a moment, to say "Sent" rather than "Waiting" when there's signal.
      await new Promise((r) => setTimeout(r, online ? 900 : 0));
      const sentNow = !pdmOutbox.pending().some((p) => p.response.id === response.id);
      // Changes: back to the interview, where a pop-up says they were saved.
      if (editing) return onDone({ sentNow });
      setFinished({ sentNow });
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
          <h2 className="text-lg font-semibold text-ink">
            {editing ? (finished.sentNow ? 'Changes saved' : 'Changes saved on this phone') : finished.sentNow ? 'Interview sent' : 'Interview saved on this phone'}
          </h2>
          <p className="text-sm text-ink-soft">
            {finished.sentNow
              ? editing
                ? 'The PDM results show the corrected answers.'
                : 'It’s in the PDM results.'
              : 'It will be sent by itself when there’s signal. Keep the portal open on this phone now and then until it goes.'}
          </p>
        </div>
        {!editing && <blockquote className="max-w-md rounded-xl bg-surface-sunken px-4 py-3 text-left text-sm italic text-ink-soft">{form.thanks}</blockquote>}
        <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
          {editing ? (
            <button type="button" className="btn-primary flex-1" onClick={() => onDone()}>
              Back to the interview
            </button>
          ) : (
            <>
              <button type="button" className="btn-primary flex-1" onClick={() => (setDraft(fresh()), setFinished(null), setChecked(false))}>
                Start another interview
              </button>
              <button type="button" className="btn-ghost flex-1" onClick={() => onDone()}>
                Back to PDM
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const header = (subtitle: string, progress: number) => (
    <header className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <button type="button" className="icon-btn -ml-2" onClick={leave} aria-label={editing ? 'Back to the interview' : 'Back to PDM (the interview is kept)'}>
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold leading-snug text-ink">{editing ? `Correcting: ${form.title}` : form.title}</h2>
          <p className="text-xs text-ink-soft">{subtitle}</p>
        </div>
        {!editing && (
          <button type="button" className="icon-btn" onClick={startOver} aria-label="Start this interview over" title="Start over">
            <RotateCcw className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-surface-sunken"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        aria-label="Interview progress"
      >
        <div className="h-full rounded-full bg-burgundy-500 transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
      </div>
      {!online && (
        <p className="flex items-center gap-2 rounded-xl bg-surface-sunken px-3.5 py-2.5 text-xs text-ink-soft">
          <CloudOff className="h-4 w-4 shrink-0" aria-hidden /> No signal. Keep going: {editing ? 'the changes are' : 'the interview is'} kept on this phone and sent later.
        </p>
      )}
    </header>
  );

  const errorLine = error && (
    <p role="alert" className="text-sm text-status-out">
      {error}
    </p>
  );

  // ── Check the answers before sending ──
  if (draft.review) {
    const missing = missingCount(plan.steps, draft.answers);
    const canSend = checked && (!editing || changed);
    const asSent = draftAsResponse(form.id, draft.id, keepAsked(form, draft.answers), editing?.interviewedAt ?? new Date().toISOString());
    const repeats = asSent ? matchesFor(asSent, others) : [];
    return (
      <div ref={top} className="flex scroll-mt-24 flex-col gap-4">
        {header(editing ? 'Tap Change to correct a part, then save.' : 'Last step: check the answers', 1)}

        <section className="card flex flex-col gap-2" aria-labelledby="pdm-review-title">
          <h3 id="pdm-review-title" className="text-base font-semibold text-ink">
            {editing ? 'The answers' : 'Check the answers before sending'}
          </h3>
          <p className="text-sm text-ink-soft">
            {editing
              ? 'Change what was recorded wrongly. Who did the interview and when stay the same; your name is noted as the last to correct it.'
              : 'Read them back to the person. Tap Change on any part to fix it.'}
          </p>
          {plan.endedBy && <p className="self-start rounded-full bg-surface-sunken px-3 py-1 text-xs font-semibold text-ink-soft">Ends early: {endReason(form, draft.answers)}</p>}
          {missing > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-status-low/10 px-3.5 py-2.5 text-sm text-ink">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-status-low" aria-hidden />
              <span>
                {missing === 1 ? '1 question has no answer.' : `${missing} questions have no answer.`} Fill it in with Change, or send as it is if the person didn’t answer.
              </span>
            </p>
          )}
          {repeats.length > 0 && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-status-low/40 bg-status-low/10 px-3.5 py-2.5 text-sm text-ink">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-status-low" aria-hidden />
              <div className="min-w-0">
                <p className="font-semibold">This may be a household already interviewed.</p>
                <p className="mt-0.5 text-ink-soft">
                  {repeats.length === 1 ? 'An interview' : `${repeats.length} interviews`} with the same barangay and household answers:
                </p>
                <ul className="mt-1.5 flex flex-col gap-0.5">
                  {repeats.slice(0, 3).map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-2 text-ink">
                      {placeLabel(x.place)}, {formatDateTime(x.interviewedAt)}
                      {x.enumeratorName && <Interviewer id={x.enumeratorId} name={x.enumeratorName} />}
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-ink-soft">
                  {editing
                    ? 'If it’s the same household, keep one and delete the other.'
                    : 'Ask the person if they were interviewed already. If they were, don’t send this one: go back and start over. If it’s a different household, send it.'}
                </p>
              </div>
            </div>
          )}
        </section>

        <AnswerSheet steps={plan.steps} answers={draft.answers} onChange={go} flagMissing />

        <label className="card flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-burgundy-500" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          <span className="text-sm text-ink">{editing ? 'I checked the changes and they are correct.' : 'I read the answers back and they are correct.'}</span>
        </label>

        {errorLine}

        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-30 flex gap-2 rounded-2xl border border-line bg-surface-raised p-2 shadow-2xl shadow-black/50">
          <button type="button" className="btn-ghost flex-1" onClick={() => (editing ? leave() : go(last))} disabled={busy}>
            <ArrowLeft className="h-4 w-4" aria-hidden /> {editing ? 'Cancel' : 'Back'}
          </button>
          <button type="button" className="btn-primary flex-[2]" onClick={() => void finish()} disabled={busy || !canSend} title={!checked ? 'Tick the box first' : undefined}>
            <BusyLabel busy={busy} busyText="Saving…">
              {editing ? 'Save changes' : 'Send interview'}
            </BusyLabel>
          </button>
        </div>
        {!checked && <p className="-mt-2 text-center text-xs text-muted">{editing ? (changed ? 'Tick the box to save.' : 'Nothing has changed yet.') : 'Tick the box to send.'}</p>}
      </div>
    );
  }

  // ── One part of the interview ──
  const isLast = step === last;
  return (
    <div ref={top} className="flex scroll-mt-24 flex-col gap-4">
      {header(`Part ${step + 1} of ${plan.steps.length}: ${current.section.title}`, (step + 1) / (plan.steps.length + 1))}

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

      {errorLine}

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-30 flex gap-2 rounded-2xl border border-line bg-surface-raised p-2 shadow-2xl shadow-black/50">
        <button type="button" className="btn-ghost flex-1" onClick={() => go(step - 1)} disabled={step === 0 || busy}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </button>
        {isLast || editing ? (
          <button type="button" className="btn-primary flex-[2]" onClick={review}>
            {editing ? 'Done with this part' : 'Check the answers'} <ArrowRight className="h-4 w-4" aria-hidden />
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
