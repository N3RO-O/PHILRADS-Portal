import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, ClipboardCheck, CloudUpload, Pencil, Trash2, TriangleAlert } from 'lucide-react';
import { useAuth } from '../components/auth/AuthProvider';
import { InterviewRunner, readDraft } from '../components/pdm/InterviewRunner';
import { InterviewGroups, PdmResults } from '../components/pdm/PdmResults';
import type { PdmListState } from '../components/pdm/PdmResults';
import { EmptyState, LoadError, Skeleton } from '../components/ui/Card';
import { SampleBadge } from '../components/ui/SampleBadge';
import { BusyLabel } from '../components/ui/BusyLabel';
import { SuccessPopup } from '../components/ui/SuccessPopup';
import { useAsyncData } from '../hooks/useAsyncData';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatDateTime, formatNumber } from '../lib/format';
import { PDM_FORMS, pdmForm, planFor } from '../pdm/logic';
import { AnswerSheet } from '../components/pdm/AnswerSheet';
import { Interviewer } from '../components/pdm/Interviewer';
import { matchesFor } from '../pdm/repeats';
import type { PdmResponse } from '../services/pdm/pdmService';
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
  return (
    <>
      <PdmRoutes />
      <DonePopup />
    </>
  );
}

/** What a finished change shows, passed along in the navigation state as `flash`. */
const FLASH = {
  saved: { title: 'Changes saved', message: 'The PDM results show the corrected answers.' },
  'saved-offline': { title: 'Changes saved on this phone', message: 'They’ll be sent by themselves when there’s signal.' },
  deleted: { title: 'Interview deleted', message: 'It’s no longer in the results or the Excel file.' },
} as const;
export type PdmFlash = keyof typeof FLASH;

/** The success pop-up after saving changes or deleting an interview. */
function DonePopup() {
  const location = useLocation();
  const navigate = useNavigate();
  const key = (location.state as { flash?: PdmFlash } | null)?.flash;
  const shown = key && key in FLASH ? FLASH[key] : null;
  const close = useCallback(() => navigate(`${location.pathname}${location.search}`, { replace: true, state: null }), [navigate, location.pathname, location.search]);
  return <SuccessPopup open={!!shown} title={shown?.title ?? ''} message={shown?.message} onClose={close} />;
}

function PdmRoutes() {
  const { form: formId, id } = useParams();
  const navigate = useNavigate();
  const editing = useLocation().pathname.startsWith('/pdm/edit/');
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
  if (id) return editing ? <EditInterview id={id} /> : <InterviewView id={id} />;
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
      <ul className="flex flex-col gap-1.5">
        {pending
          .filter((p) => !p.error)
          .map((p) => (
            <li key={p.response.id}>
              <Link to={`/pdm/i/${p.response.id}`} className="tile tap flex items-center gap-3 px-3.5 py-2.5 text-sm transition hover:bg-surface-raised">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{placeLabel(p.response.place) || NO_PLACE_LABEL}</span>
                  <span className="block truncate text-xs text-ink-soft">
                    {p.edit ? 'Changes to ' : ''}
                    {pdmForm(p.response.form)?.short}, {formatDateTime(p.response.interviewedAt)}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
      </ul>
      {refused.map((p) => (
        <div key={p.response.id} role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-status-out/10 px-3.5 py-2.5 text-sm">
          <TriangleAlert className="h-4 w-4 shrink-0 text-status-out" aria-hidden />
          <span className="min-w-0 flex-1 text-ink">
            {p.edit ? 'Changes to ' : ''}
            {pdmForm(p.response.form)?.short}, {formatDateTime(p.response.interviewedAt)}: {p.error}
          </span>
          <button type="button" className="chip" onClick={() => void pdmOutbox.retry(p.response.id)}>
            Try again
          </button>
          <button
            type="button"
            className="chip"
            onClick={() =>
              window.confirm(p.edit ? 'Drop these changes? The interview stays as it was on the server.' : 'Delete this interview from the phone? It hasn’t reached the server, so it will be lost.') &&
              void pdmOutbox.discard(p.response.id)
            }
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

/** One interview: what's on the phone (not sent yet, or changes waiting) or else what's on the server. */
function useInterview(id: string) {
  const pending = usePending().find((p) => p.response.id === id);
  const list = useAsyncData(() => pdmService.list());
  const { refresh } = list;
  useEffect(
    () =>
      pdmOutbox.subscribe((e) => {
        if (e.type === 'synced') refresh();
      }),
    [refresh],
  );
  const saved = list.data?.find((x) => x.id === id);
  return { list, pending, r: pending?.response ?? saved, saved };
}

/** Only administrators (pdm.manage) correct or delete an interview. */
function useCanEdit() {
  const { can } = useAuth();
  return (_r: PdmResponse) => can('pdm.manage');
}

const Missing = () => (
  <EmptyState icon={ClipboardCheck} title="This interview isn’t here" action={<Link to="/pdm" className="btn-ghost min-h-10 px-4 text-sm">Back to PDM</Link>}>
    It may have been deleted.
  </EmptyState>
);

/** One interview: every question asked and its answer, with Correct and Delete for those allowed. */
function InterviewView({ id }: { id: string }) {
  const { can } = useAuth();
  const canEdit = useCanEdit();
  const navigate = useNavigate();
  const { list, pending, r, saved } = useInterview(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = r ? pdmForm(r.form) : undefined;

  if (!pending && list.status === 'loading') return <Skeleton className="h-96" />;
  if (!pending && list.status === 'error') return <LoadError message={list.error.message} onRetry={list.refresh} />;
  if (!r || !form) return <Missing />;

  const steps = planFor(form, r.answers).steps;
  const repeats = matchesFor(r, list.data ?? []);
  const remove = async () => {
    if (!window.confirm('Delete this interview? It will be removed from the results and the Excel file. This can’t be undone.')) return;
    setBusy(true);
    setError(null);
    try {
      await pdmService.remove(r.id);
      if (pending) await pdmOutbox.discard(r.id);
      navigate('/pdm?tab=list', { replace: true, state: { flash: 'deleted' satisfies PdmFlash } });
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
          {formatDateTime(r.interviewedAt)}
          {r.editedAt && (
            <>
              <br />
              Corrected {formatDateTime(r.editedAt)}
              {r.editedByName ? ` by ${r.editedByName}` : ''}
            </>
          )}
        </p>
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          Interviewed by <Interviewer id={r.enumeratorId} name={r.enumeratorName} large />
        </p>
        <div className="flex flex-wrap gap-2">
          {r.endedEarly && <p className="rounded-full bg-surface-sunken px-3 py-1 text-xs font-semibold text-ink-soft">Ended early: {r.endedEarly}</p>}
          {pending && (
            <p className="flex items-center gap-1.5 rounded-full bg-uplift/10 px-3 py-1 text-xs font-semibold text-uplift">
              <CloudUpload className="h-3.5 w-3.5" aria-hidden /> {pending.edit ? 'Changes waiting to send' : 'Waiting to send from this phone'}
            </p>
          )}
        </div>
        {repeats.length > 0 && (
          <div className="rounded-xl border border-status-low/40 bg-status-low/10 px-3.5 py-2.5 text-sm">
            <p className="flex items-center gap-2 font-semibold text-ink">
              <TriangleAlert className="h-4 w-4 shrink-0 text-status-low" aria-hidden /> Possible repeat
            </p>
            <p className="mt-0.5 text-ink-soft">Same barangay and household answers as:</p>
            <ul className="mt-1 flex flex-col gap-0.5">
              {repeats.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-2">
                  <Link to={`/pdm/i/${x.id}`} className="link">
                    {formatDateTime(x.interviewedAt)}
                  </Link>
                  <Interviewer id={x.enumeratorId} name={x.enumeratorName} />
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-ink-soft">
              {canEdit(r) ? 'If it’s the same household, keep one and delete the other.' : 'If it’s the same household, tell an administrator so one can be deleted.'}
            </p>
          </div>
        )}
        {canEdit(r) && (
          <Link to={`/pdm/edit/${r.id}`} className="btn-primary mt-1 self-start">
            <Pencil className="h-4 w-4" aria-hidden /> Correct answers
          </Link>
        )}
      </header>
      <AnswerSheet steps={steps} answers={r.answers} editHref={canEdit(r) ? (i) => `/pdm/edit/${r.id}?part=${i}` : undefined} />
      {can('pdm.manage') && saved && (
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

/** Correct an interview's answers: the same screens as the interview, opened on the answers. */
function EditInterview({ id }: { id: string }) {
  const navigate = useNavigate();
  const part = new URLSearchParams(useLocation().search).get('part');
  const canEdit = useCanEdit();
  const { list, pending, r } = useInterview(id);
  const form = r ? pdmForm(r.form) : undefined;
  if (!pending && list.status === 'loading') return <Skeleton className="h-96" />;
  if (!pending && list.status === 'error') return <LoadError message={list.error.message} onRetry={list.refresh} />;
  if (!r || !form) return <Missing />;
  if (!canEdit(r))
    return (
      <EmptyState icon={ClipboardCheck} title="You can’t correct this interview" action={<Link to={`/pdm/i/${id}`} className="btn-ghost min-h-10 px-4 text-sm">Back to the interview</Link>}>
        Only an administrator can correct or delete an interview.
      </EmptyState>
    );
  return (
    <InterviewRunner
      key={r.id}
      form={form}
      editing={r}
      startPart={part !== null && /^\d+$/.test(part) ? Number(part) : undefined}
      onDone={(saved) =>
        navigate(`/pdm/i/${id}`, { replace: true, state: saved ? { flash: (saved.sentNow ? 'saved' : 'saved-offline') satisfies PdmFlash } : undefined })
      }
    />
  );
}
