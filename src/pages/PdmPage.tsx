import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, ClipboardCheck, CloudUpload, Trash2, TriangleAlert } from 'lucide-react';
import { useAuth } from '../components/auth/AuthProvider';
import { InterviewRunner, readDraft } from '../components/pdm/InterviewRunner';
import { InterviewGroups, PdmResults } from '../components/pdm/PdmResults';
import type { PdmListState } from '../components/pdm/PdmResults';
import { EmptyState, LoadError, Skeleton } from '../components/ui/Card';
import { SampleBadge } from '../components/ui/SampleBadge';
import { BusyLabel } from '../components/ui/BusyLabel';
import { useAsyncData } from '../hooks/useAsyncData';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatDateTime, formatNumber } from '../lib/format';
import { PDM_FORMS, answerText, pdmForm, planFor, questionTitle } from '../pdm/logic';
import { NO_PLACE_LABEL, placeLabel } from '../pdm/places';
import { pdmOutbox, pdmService } from '../services';
import { dataSource } from '../config/env';

/** Interviews waiting on this phone, kept in step with the outbox. */
function usePending() {
  return useSyncExternalStore(
    (fn) => pdmOutbox.subscribe(fn),
    () => pdmOutbox.pending(),
    () => pdmOutbox.pending(),
  );
}

/**
 * PDM: post-distribution monitoring. Enumerators (pdm.record) interview beneficiaries with the two
 * PHILRADS forms, with or without signal; pdm.read sees every interview, the summary per question
 * and the Excel download.
 */
export function PdmPage() {
  const { form: formId, id } = useParams();
  const navigate = useNavigate();
  if (formId) {
    const form = pdmForm(formId);
    if (!form)
      return (
        <EmptyState icon={ClipboardCheck} title="This form isn’t here" action={<Link to="/pdm" className="btn-ghost min-h-10 px-4 text-sm">Back to PDM</Link>}>
          It may have been renamed.
        </EmptyState>
      );
    return <InterviewRunner key={form.id} form={form} onDone={() => navigate('/pdm')} />;
  }
  if (id) return <InterviewView id={id} />;
  return <PdmHome />;
}

function PdmHome() {
  const { can } = useAuth();
  const canRecord = can('pdm.record');
  const canRead = can('pdm.read');
  const list = useAsyncData(() => pdmService.list());
  // A sent interview shows up in the list.
  const { refresh } = list;
  useEffect(
    () =>
      pdmOutbox.subscribe((e) => {
        if (e.type === 'synced') refresh();
      }),
    [refresh],
  );

  return (
    <div className="flex flex-col gap-6">
      {canRecord && (
        <section aria-labelledby="pdm-new" className="flex flex-col gap-3">
          <h2 id="pdm-new" className="text-base font-semibold text-ink">
            Start an interview
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {PDM_FORMS.map((f) => {
              const draft = readDraft(f.id);
              return (
                <li key={f.id}>
                  <Link to={`/pdm/new/${f.id}`} className="tile tap group flex h-full items-start gap-3 p-4 transition hover:bg-surface-raised">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-burgundy-500/15 text-burgundy-300" aria-hidden>
                      <ClipboardCheck className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug text-ink">{f.title}</span>
                      <span className="mt-0.5 block text-xs text-ink-soft">{f.summary}</span>
                      {draft && <span className="mt-2 inline-block rounded-full border border-line px-2 py-px text-[0.6875rem] font-semibold text-ink-soft">Continue the interview in progress</span>}
                    </span>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Waiting />

      {canRead ? <PdmResults list={list} /> : <Mine list={list} />}
    </div>
  );
}

/** Finished interviews still on this phone. */
function Waiting() {
  const pending = usePending();
  const online = useOnlineStatus();
  const [busy, setBusy] = useState(false);
  if (!pending.length) return null;
  const refused = pending.filter((p) => p.error);
  const sendNow = async () => {
    setBusy(true);
    await pdmOutbox.sync().catch(() => undefined);
    setBusy(false);
  };
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="pdm-waiting">
      <div className="flex flex-wrap items-center gap-3">
        <CloudUpload className="h-5 w-5 shrink-0 text-uplift" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="pdm-waiting" className="font-semibold text-ink">
            {pending.length === 1 ? '1 interview waiting to send' : `${formatNumber(pending.length)} interviews waiting to send`}
          </h2>
          <p className="text-xs text-ink-soft">{online ? 'Kept on this phone until they reach the server.' : 'No signal. They’re kept on this phone and sent when you’re back online.'}</p>
        </div>
        <button type="button" className="btn-ghost min-h-10 px-4 text-sm" onClick={() => void sendNow()} disabled={!online || busy}>
          <BusyLabel busy={busy} busyText="Sending…">
            Send now
          </BusyLabel>
        </button>
      </div>
      {refused.map((p) => (
        <div key={p.response.id} role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-status-out/10 px-3.5 py-2.5 text-sm">
          <TriangleAlert className="h-4 w-4 shrink-0 text-status-out" aria-hidden />
          <span className="min-w-0 flex-1 text-ink">
            {pdmForm(p.response.form)?.short}, {formatDateTime(p.response.interviewedAt)}: {p.error}
          </span>
          <button type="button" className="chip" onClick={() => void pdmOutbox.retry(p.response.id)}>
            Try again
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => window.confirm('Delete this interview from the phone? It hasn’t reached the server, so it will be lost.') && void pdmOutbox.discard(p.response.id)}
          >
            Delete
          </button>
        </div>
      ))}
    </section>
  );
}

/** Enumerators without pdm.read: their own interviews, by day. */
function Mine({ list }: { list: PdmListState }) {
  const n = list.data?.length ?? 0;
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="pdm-mine">
      <h2 id="pdm-mine" className="card-title flex flex-wrap items-center gap-2">
        Your interviews {list.status === 'success' && n > 0 && <span className="text-sm font-normal text-ink-soft">{formatNumber(n)} interviewed</span>}
        {dataSource === 'mock' && <SampleBadge />}
      </h2>
      {list.status === 'loading' ? (
        <Skeleton className="h-24" />
      ) : list.status === 'error' ? (
        <LoadError message={list.error.message} onRetry={list.refresh} />
      ) : !n ? (
        <p className="text-sm text-ink-soft">Interviews you send show here.</p>
      ) : (
        <InterviewGroups rows={list.data} by="day" showForm />
      )}
    </section>
  );
}

/** One interview, read only: every question asked and its answer. */
function InterviewView({ id }: { id: string }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const list = useAsyncData(() => pdmService.list());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r = list.data?.find((x) => x.id === id);
  const form = r ? pdmForm(r.form) : undefined;

  if (list.status === 'loading') return <Skeleton className="h-96" />;
  if (list.status === 'error') return <LoadError message={list.error.message} onRetry={list.refresh} />;
  if (!r || !form)
    return (
      <EmptyState icon={ClipboardCheck} title="This interview isn’t here" action={<Link to="/pdm" className="btn-ghost min-h-10 px-4 text-sm">Back to PDM</Link>}>
        It may have been deleted.
      </EmptyState>
    );

  const steps = planFor(form, r.answers).steps;
  const remove = async () => {
    if (!window.confirm('Delete this interview? It will be removed from the results and the Excel file. This can’t be undone.')) return;
    setBusy(true);
    setError(null);
    try {
      await pdmService.remove(r.id);
      navigate('/pdm?tab=list', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the interview.');
      setBusy(false);
    }
  };

  return (
    <article className="flex flex-col gap-4">
      <header className="card flex flex-col gap-2">
        <Link to="/pdm?tab=list" className="link self-start">
          ← All interviews
        </Link>
        <h2 className="text-lg font-semibold leading-snug text-ink">{placeLabel(r.place) || NO_PLACE_LABEL}</h2>
        <p className="text-sm text-ink-soft">
          {form.title}
          <br />
          {formatDateTime(r.interviewedAt)} · by {r.enumeratorName}
        </p>
        {r.endedEarly && <p className="self-start rounded-full bg-surface-sunken px-3 py-1 text-xs font-semibold text-ink-soft">Ended early: {r.endedEarly}</p>}
      </header>
      {steps.map(({ section, questions }) => (
        <section key={section.id} className="card flex flex-col gap-3" aria-label={section.title}>
          <h3 className="font-semibold text-ink">{section.title}</h3>
          <dl className="flex flex-col gap-3">
            {questions.map((q) => (
              <div key={q.id} className="flex flex-col gap-0.5">
                <dt className="text-xs text-ink-soft">{questionTitle(q)}</dt>
                <dd className="text-sm text-ink">{answerText(q, r.answers) || <span className="text-muted">No answer</span>}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      {can('pdm.read') && (
        <div className="flex flex-col gap-2">
          {error && (
            <p role="alert" className="text-sm text-status-out">
              {error}
            </p>
          )}
          <button type="button" className="btn-ghost self-start text-status-out" onClick={() => void remove()} disabled={busy}>
            <Trash2 className="h-4 w-4" aria-hidden />
            <BusyLabel busy={busy} busyText="Deleting…">
              Delete interview
            </BusyLabel>
          </button>
        </div>
      )}
    </article>
  );
}
