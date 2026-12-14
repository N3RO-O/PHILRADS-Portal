import { useState, type FormEvent } from 'react';
import { ChevronDown, Loader2, Pencil } from 'lucide-react';
import { formatNumber } from '../../lib/format';
import { activitiesService } from '../../services';
import { programMeta, type ProgramActivity } from '../../services/activities/types';
import { RecordDetails } from './RecordDetails';
import { peso } from './StatsBento';

/** "320 households · 1,200 people", or what was recorded. */
export function beneficiaries(a: ProgramActivity) {
  const parts = [a.householdsServed !== null && `${formatNumber(a.householdsServed)} households`, a.individualsServed !== null && `${formatNumber(a.individualsServed)} people`].filter(Boolean);
  return parts.length ? parts.join(' · ') : (a.servedNote ?? '—');
}

/** The donation amount and donors of one record, for administrators and coordinators who manage projects. */
function DonationEditor({ a, onSaved }: { a: ProgramActivity; onSaved: (fund: { funding: number | null; donors: string | null }) => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(a.funding !== null ? String(a.funding) : '');
  const [donors, setDonors] = useState(a.donors ?? '');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | string>('idle');
  if (a.source === 'Projects module')
    return <p className="text-xs text-muted">This record comes from the Projects page: its amount and donor are set on the project.</p>;
  if (!open)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-ghost min-h-9 gap-2 px-3 text-xs" onClick={() => setOpen(true)}>
          <Pencil className="h-3.5 w-3.5" aria-hidden /> {a.funding === null && !a.donors ? 'Add donation' : 'Change donation'}
        </button>
        {state === 'saved' && <span className="text-xs font-semibold text-status-in">Saved</span>}
      </div>
    );
  const amountNumber = value.trim() === '' ? null : Number(value.replace(/[₱,\s]/g, ''));
  const bad = amountNumber !== null && (!Number.isFinite(amountNumber) || amountNumber < 0);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (bad) return;
    setState('saving');
    const fund = { funding: amountNumber, donors: donors.trim() || null };
    try {
      await activitiesService.setFunding(a.id, fund);
      onSaved(fund);
      setState('saved');
      setOpen(false);
    } catch (err) {
      setState(err instanceof Error ? err.message : 'The donation was not saved.');
    }
  };
  return (
    <form className="flex flex-col gap-3 rounded-xl border border-line p-3" onSubmit={save}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_1fr]">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-ink-soft">Amount in pesos (optional)</span>
          <input className="field" inputMode="decimal" placeholder="e.g. 250000" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={bad} />
          {bad && <span className="text-xs text-status-out">Type a number, like 250000.</span>}
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-ink-soft">Donor or funder</span>
          <input className="field" placeholder="e.g. Sample Hope Foundation & individual donors" value={donors} onChange={(e) => setDonors(e.target.value)} />
        </label>
      </div>
      {state !== 'idle' && state !== 'saving' && state !== 'saved' && (
        <p role="alert" className="text-xs text-status-out">
          {state}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary min-h-9 gap-2 px-4 text-xs" disabled={state === 'saving' || bad}>
          {state === 'saving' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />} Save donation
        </button>
        <button type="button" className="btn-ghost min-h-9 px-4 text-xs" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The table's columns: date, project, category, location, beneficiaries, then donor and amount. */
const COLS = (funding: boolean) =>
  funding ? 'md:grid-cols-[7rem_minmax(0,2fr)_7.5rem_minmax(0,1.1fr)_9rem_minmax(0,1.1fr)_6.5rem]' : 'md:grid-cols-[7rem_minmax(0,2fr)_7.5rem_minmax(0,1.2fr)_10rem]';

function Row({ a, showFunding, canEdit, onSaved }: { a: ProgramActivity; showFunding: boolean; canEdit: boolean; onSaved: (id: string, fund: { funding: number | null; donors: string | null }) => void }) {
  const [open, setOpen] = useState(false);
  const p = programMeta(a.program);
  const status = a.status !== 'completed' && <span className="badge ml-2 border-line align-middle text-ink-soft">{a.status === 'scheduled' ? 'Scheduled' : 'Ongoing'}</span>;
  return (
    <li className="border-b border-line/60 last:border-b-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-2 py-3 text-left text-sm transition-colors hover:bg-ink/[0.03] md:items-center">
        {/* Phone: a short card. */}
        <span className="flex min-w-0 flex-1 flex-col gap-1 md:hidden">
          <span className="flex items-start gap-2">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden />
            <span className="font-semibold leading-snug text-ink">
              {a.activity}
              {status}
            </span>
          </span>
          <span className="pl-4 text-xs text-muted">
            {a.dateLabel} · {p.short} · {a.site}
          </span>
          <span className="flex flex-wrap justify-between gap-x-3 pl-4 text-xs tabular-nums text-ink">
            <span>{beneficiaries(a)}</span>
            {showFunding && (a.donors || a.funding !== null) && (
              <span className="text-ink-soft">
                {a.donors ?? ''}
                {a.funding !== null && <span className="ml-1 font-semibold text-ink">{peso(a.funding)}</span>}
              </span>
            )}
          </span>
        </span>
        {/* Wider screens: a table row. */}
        <span className={`hidden min-w-0 flex-1 items-center gap-x-3 md:grid ${COLS(showFunding)}`}>
          <span className="text-xs text-ink-soft">{a.dateLabel}</span>
          <span className="min-w-0 font-semibold leading-snug text-ink">
            {a.activity}
            {status}
          </span>
          <span className="flex items-center gap-1.5 text-xs text-ink-soft">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden />
            {p.short}
          </span>
          <span className="truncate text-xs text-ink-soft" title={a.site}>
            {a.site}
          </span>
          <span className="text-xs tabular-nums text-ink">{beneficiaries(a)}</span>
          {showFunding && (
            <>
              <span className="min-w-0 truncate text-xs text-ink-soft" title={a.donors ?? undefined}>
                {a.donors ?? '—'}
              </span>
              <span className="text-right text-xs font-semibold tabular-nums text-ink">{a.funding !== null ? peso(a.funding) : '—'}</span>
            </>
          )}
        </span>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-muted transition-transform md:mt-0 ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <div className={`expand ${open ? 'is-open' : ''}`} aria-hidden={!open}>
        <div>
          {open && (
            <div className="flex flex-col gap-3 px-2 pb-4">
              <RecordDetails a={a} />
              {canEdit && <DonationEditor a={a} onSaved={(fund) => onSaved(a.id, fund)} />}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

const PAGE = 50;

/**
 * The projects in the view as a table: date, project, category, location, beneficiaries, and for
 * administrators and coordinators the donor and amount. On a phone each project is a short card.
 * Opening a row shows everything recorded, and lets those who manage projects add a donation.
 */
export function RecordsTable({ list, showFunding, canEdit, onSaved }: { list: ProgramActivity[]; showFunding: boolean; canEdit: boolean; onSaved: (id: string, fund: { funding: number | null; donors: string | null }) => void }) {
  const [limit, setLimit] = useState(PAGE);
  const head = ['Date', 'Project', 'Category', 'Location', 'Beneficiaries', ...(showFunding ? ['Donor / funder', 'Amount'] : [])];
  return (
    <div className="flex flex-col">
      <div className={`hidden gap-x-3 border-b border-line py-2 pl-2 pr-9 text-[0.6875rem] font-semibold text-muted md:grid ${COLS(showFunding)}`} aria-hidden>
        {head.map((h) => (
          <span key={h} className={h === 'Amount' ? 'text-right' : ''}>
            {h}
          </span>
        ))}
      </div>
      <ul>
        {list.slice(0, limit).map((a) => (
          <Row key={a.id} a={a} showFunding={showFunding} canEdit={canEdit} onSaved={onSaved} />
        ))}
      </ul>
      {list.length > limit && (
        <button type="button" className="btn-ghost mt-3 self-center" onClick={() => setLimit((l) => l + PAGE)}>
          Show {formatNumber(Math.min(PAGE, list.length - limit))} more of {formatNumber(list.length - limit)}
        </button>
      )}
    </div>
  );
}
