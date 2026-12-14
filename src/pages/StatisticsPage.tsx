import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, CalendarDays, ChevronDown, FileSpreadsheet, Home, MapPin, Search, Shapes, UsersRound, Wallet, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '../components/auth/AuthProvider';
import { RecordsTable } from '../components/statistics/RecordsTable';
import { ByCategory, OverTime, TopDonorsTile, TopPlaces, amount, households, people, pesoShort } from '../components/statistics/StatsBento';
import { SyncSheet } from '../components/statistics/SyncSheet';
import { LoadError, Skeleton } from '../components/ui/Card';
import { ReportButtons } from '../components/ui/ReportButtons';
import { RollingNumber } from '../components/ui/RollingNumber';
import { SampleBadge } from '../components/ui/SampleBadge';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatNumber } from '../lib/format';
import { todayKey } from '../lib/inventory';
import { previousPeriod, totals } from '../lib/kpi';
import { statsReport } from '../lib/statsReport';
import { buckets as toBuckets, dayOf, inWhen, monthName, stepFor, whenText, type StatsWhen } from '../lib/statsWhen';
import { activitiesService } from '../services';
import { byNewest, PROGRAMS, programMeta, siteKey, withoutFunding, type ProgramActivity, type ProgramKey } from '../services/activities/types';

type Fund = { funding: number | null; donors: string | null };

/** The When dropdown's value for a view: "all", "y:2026", "m:2026-03" or "range". */
const whenValue = (w: StatsWhen) => (w.kind === 'all' ? 'all' : w.kind === 'year' ? `y:${w.year}` : w.kind === 'month' ? `m:${w.month}` : 'range');

/**
 * Statistics: PHILRADS projects since 2023, kept simple. Pick a time (all time, a year, a month or
 * any dates) and a category; the page shows the key figures, projects over time in the steps that
 * suit the time (years, months or days), by category, the top locations and, for administrators and
 * coordinators, donors and amounts, then every project in a table: date, project, category,
 * location, beneficiaries, donor and amount. All of it downloads for Word or saves as a PDF.
 * Those who manage projects can add a donation to a record, and sync records from the workbook.
 */
export function StatisticsPage() {
  const { can } = useAuth();
  const canFunding = can('funding.read');
  const canSync = can('projects.manage');
  const q = useAsyncData(() => activitiesService.list());
  const [when, setWhen] = useState<StatsWhen>({ kind: 'all' });
  const [program, setProgram] = useState<ProgramKey | 'all'>('all');
  const [search, setSearch] = useState('');
  const [syncOpen, setSyncOpen] = useState(false);
  const [synced, setSynced] = useState(false);
  // Donations saved on this page, shown at once without reloading everything.
  const [funds, setFunds] = useState<Record<string, Fund>>({});
  // The database already withholds funding from other roles; this does the same for the sample data.
  const all = useMemo(
    () => (q.status === 'success' ? q.data.map((a) => ({ ...a, ...funds[a.id] })).map((a) => (canFunding ? a : withoutFunding(a))).sort(byNewest) : []),
    [q.status, q.data, canFunding, funds],
  );
  const today = todayKey();
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = today.slice(0, 7);
  const years = useMemo(() => [...new Set(all.map((a) => a.year))].sort((a, b) => b - a), [all]);
  const months = useMemo(() => [...new Set(all.map(dayOf).filter((d): d is string => !!d).map((d) => d.slice(0, 7)))].sort().reverse(), [all]);

  const needle = search.trim().toLowerCase();
  const matches = (a: ProgramActivity) => !needle || [a.activity, a.site, a.response, canFunding ? a.donors : null, a.partner, a.contactPerson, a.dateLabel].some((s) => s?.toLowerCase().includes(needle));
  const shown = useMemo(() => all.filter((a) => inWhen(a, when) && (program === 'all' || a.program === program) && matches(a)), [all, when, program, needle, canFunding]);

  if (q.status === 'error') return <LoadError message={q.error.message} onRetry={q.reload} />;
  if (q.status === 'loading')
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-72" />
        <Skeleton className="h-96" />
      </div>
    );

  const done = shown.filter((a) => a.status !== 'scheduled');
  const places = new Set(done.filter((a) => a.lat !== null).map((a) => siteKey({ lat: a.lat!, lng: a.lng! }))).size;
  const funded = done.filter((a) => a.funding !== null);
  const filtered = when.kind !== 'all' || program !== 'all' || !!needle;
  const step = stepFor(when, done);
  const time = toBuckets(done, when, step);
  // With one year picked, each figure also shows its change from the year before (the same stretch of it, for this year).
  const year = when.kind === 'year' ? when.year : null;
  const before = year !== null && all.some((a) => a.year === year - 1) ? totals(previousPeriod(all.filter((a) => (program === 'all' || a.program === program) && matches(a)), year, today)) : null;
  const vs = year === thisYear ? `vs this time in ${thisYear - 1}` : `vs ${(year ?? 0) - 1}`;
  const label = whenText(when);
  const category = program === 'all' ? 'All categories' : programMeta(program).label;
  const pickWhen = (v: string) => {
    if (v === 'all') return setWhen({ kind: 'all' });
    if (v === 'range') return setWhen({ kind: 'range', from: when.kind === 'month' ? `${when.month}-01` : when.kind === 'year' ? `${when.year}-01-01` : '', to: '' });
    if (v.startsWith('y:')) return setWhen({ kind: 'year', year: Number(v.slice(2)) });
    setWhen({ kind: 'month', month: v.slice(2) });
  };
  const clear = () => {
    setWhen({ kind: 'all' });
    setProgram('all');
    setSearch('');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Title, search and the report */}
      <section className="card flex animate-fade-up flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="card-title flex items-center gap-2">
              Projects since {years[years.length - 1] ?? 2023} {activitiesService.source === 'mock' && <SampleBadge />}
            </h2>
            <p className="card-note">Pick a time and a category. The report has the same charts and every project.</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {canSync && (
              <button type="button" className="btn-ghost flex-1 gap-2 sm:flex-none" onClick={() => setSyncOpen(true)}>
                <FileSpreadsheet className="h-4 w-4" aria-hidden /> Sync
              </button>
            )}
            <ReportButtons
              className="flex-[2] sm:flex-none"
              build={() => statsReport({ list: shown, when: label, category, search: search.trim(), today, step, buckets: time.buckets, withFunding: canFunding })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr]">
          <Picker label="When" icon={CalendarDays} value={whenValue(when)} onChange={pickWhen}>
            <option value="all">All time</option>
            <option value={`y:${thisYear}`}>This year ({thisYear})</option>
            <option value={`m:${thisMonth}`}>This month ({monthName(thisMonth)})</option>
            <option value="range">Pick dates…</option>
            <optgroup label="Year">
              {years
                .filter((y) => y !== thisYear)
                .map((y) => (
                  <option key={y} value={`y:${y}`}>
                    {y}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Month">
              {months
                .filter((m) => m !== thisMonth)
                .map((m) => (
                  <option key={m} value={`m:${m}`}>
                    {monthName(m)}
                  </option>
                ))}
            </optgroup>
          </Picker>
          <Picker label="Category" icon={Shapes} value={program} onChange={(v) => setProgram(v as ProgramKey | 'all')}>
            <option value="all">All categories</option>
            {PROGRAMS.filter((p) => all.some((a) => a.program === p.key)).map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </Picker>
          <label className="relative block min-[420px]:col-span-2 lg:col-span-1">
            <span className="sr-only">Search projects</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input className="field h-full min-h-[3.25rem] pl-9 pr-9" placeholder={canFunding ? 'Search project, place, donor…' : 'Search project, place, partner…'} value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:text-ink" onClick={() => setSearch('')} aria-label="Clear search">
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </label>
        </div>
        {when.kind === 'range' && (
          <div className="grid grid-cols-2 gap-2 sm:max-w-md">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-soft">From</span>
              <input type="date" className="field" value={when.from} max={when.to || undefined} onChange={(e) => setWhen({ ...when, from: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-soft">To</span>
              <input type="date" className="field" value={when.to} min={when.from || undefined} onChange={(e) => setWhen({ ...when, to: e.target.value })} />
            </label>
          </div>
        )}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft" aria-live="polite">
          <span>
            Showing <span className="font-semibold text-ink">{formatNumber(shown.length)}</span> {shown.length === 1 ? 'project' : 'projects'} · {label.replace(/^(All|From|Up)\b/, (w) => w.toLowerCase())} · {program === 'all' ? 'all categories' : category}
            {needle && <> · matching “{search.trim()}”</>}
          </span>
          {filtered && (
            <button type="button" className="link text-xs" onClick={clear}>
              <X className="h-3.5 w-3.5" aria-hidden /> Show all
            </button>
          )}
        </p>
      </section>

      {/* Key figures */}
      <section className={`grid animate-fade-up grid-cols-2 gap-3 [animation-delay:60ms] ${canFunding ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`} aria-label="Key figures">
        <Kpi icon={CalendarDays} tone="bg-uplift/15 text-uplift" label="projects" value={formatNumber(done.length)} note={shown.length > done.length ? `+${shown.length - done.length} scheduled` : 'done or ongoing'} change={before && { by: done.length - before.activities, vs }} />
        <Kpi icon={UsersRound} tone="bg-status-in/15 text-status-in" label="people reached" value={formatNumber(people(done))} note="where recorded" change={before && { by: people(done) - before.people, vs }} />
        <Kpi icon={Home} tone="bg-[#60A5FA]/15 text-[#60A5FA]" label="households reached" value={formatNumber(households(done))} note="where recorded" change={before && { by: households(done) - before.households, vs }} />
        <Kpi icon={MapPin} tone="bg-burgundy-500/15 text-burgundy-400" label="places" value={formatNumber(places)} note="barangays, towns, provinces" change={before && { by: places - before.places, vs }} />
        {canFunding && (
          <Kpi
            icon={Wallet}
            tone="bg-status-low/15 text-status-low"
            label="donations"
            value={funded.length ? pesoShort(amount(funded)) : '—'}
            note={funded.length ? `for ${funded.length} of ${done.length} projects` : 'none recorded'}
            className="col-span-2 lg:col-span-1"
          />
        )}
      </section>

      {/* Charts */}
      <div className="grid animate-fade-up grid-cols-1 gap-3 [animation-delay:120ms] lg:grid-cols-3">
        <OverTime
          step={step}
          buckets={time.buckets}
          undated={time.undated.length}
          showAmount={canFunding}
          onPick={(b) => setWhen(step === 'year' ? { kind: 'year', year: Number(b.key) } : { kind: 'month', month: b.key })}
        />
        <ByCategory list={done} active={program} onPick={setProgram} />
      </div>
      <div className={`grid animate-fade-up grid-cols-1 gap-3 [animation-delay:150ms] ${canFunding ? 'md:grid-cols-2' : ''}`}>
        <TopPlaces list={done} onPick={setSearch} />
        {canFunding && <TopDonorsTile list={done} onPick={setSearch} />}
      </div>

      {/* Every project */}
      <section className="card flex animate-fade-up flex-col gap-2 [animation-delay:180ms]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="card-title">Projects</h3>
          <p className="text-xs text-muted">Open a project for everything recorded{canFunding && canSync ? ', or to add a donation' : ''}.</p>
        </div>
        {shown.length === 0 ? (
          <p className="py-6 text-sm text-muted">
            No projects match.{' '}
            <button type="button" className="link" onClick={clear}>
              Show all
            </button>
          </p>
        ) : (
          <RecordsTable list={shown} showFunding={canFunding} canEdit={canFunding && canSync} onSaved={(id, fund) => setFunds((f) => ({ ...f, [id]: fund }))} />
        )}
      </section>

      {canSync && (
        <SyncSheet
          open={syncOpen}
          onClose={() => {
            setSyncOpen(false);
            // Reloading shows the page's loading state, so it waits until the summary has been read.
            if (synced) q.refresh();
            setSynced(false);
          }}
          records={all}
          withFunding={canFunding}
          onSynced={() => setSynced(true)}
        />
      )}
    </div>
  );
}

/** A key figure in plain words: an icon, the number, what it counts and a note. */
function Kpi({ icon: Icon, tone, label, value, note, change, className = '' }: { icon: typeof Home; tone: string; label: string; value: string; note: string; change?: { by: number; vs: string } | null; className?: string }) {
  return (
    <div className={`tile flex items-start gap-3 p-4 ${className}`}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`} aria-hidden>
        <Icon className="h-5 w-5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="font-display text-2xl tabular-nums leading-tight tracking-wide sm:text-3xl">{/\d/.test(value) ? <RollingNumber value={value} /> : value}</p>
        <p className="text-sm font-medium text-ink-soft">{label}</p>
        <p className="text-xs text-muted">{note}</p>
        {change && (
          <p className={`mt-0.5 text-xs font-semibold tabular-nums ${change.by > 0 ? 'text-status-in' : change.by < 0 ? 'text-status-out' : 'text-muted'}`}>
            {change.by > 0 ? <ArrowUpRight className="-mt-0.5 mr-0.5 inline h-3.5 w-3.5" aria-hidden /> : change.by < 0 ? <ArrowDownRight className="-mt-0.5 mr-0.5 inline h-3.5 w-3.5" aria-hidden /> : null}
            {change.by > 0 ? '+' : change.by < 0 ? '−' : ''}
            {change.by === 0 ? 'No change' : formatNumber(Math.abs(change.by))} <span className="font-medium text-muted">{change.vs}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/** A labelled dropdown: the label sits small above the value, inside the field. */
function Picker({ label, icon: Icon, value, onChange, children }: { label: string; icon: typeof Home; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="relative block">
      <span className="pointer-events-none absolute left-4 top-2 flex items-center gap-1 text-[0.6875rem] font-semibold text-muted">
        <Icon className="h-3 w-3" aria-hidden /> {label}
      </span>
      <select className="field appearance-none pb-2 pr-10 pt-6 font-semibold" value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
    </label>
  );
}
