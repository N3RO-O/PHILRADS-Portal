import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart3, CalendarDays, ChevronDown, ChevronRight, CircleCheck, CircleX, ClipboardCheck, Copy, Download, List, MapPin, Users, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { EmptyState, LoadError, Skeleton } from '../ui/Card';
import { ReportButtons } from '../ui/ReportButtons';
import { SampleBadge } from '../ui/SampleBadge';
import { dataSource } from '../../config/env';
import type { useAsyncData } from '../../hooks/useAsyncData';
import { downloadCsv } from '../../lib/csv';
import { formatNumber, formatTime, manilaDayKey } from '../../lib/format';
import { pdmCsv } from '../../pdm/exportCsv';
import { pdmReport } from '../../pdm/report';
import { PDM_FORMS, pdmForm } from '../../pdm/logic';
import { NO_PLACE_LABEL, formatDayKey, formatMonthKey, groupInterviews, inWhen, placeKey, placeLabel, todayKey, whenLabel } from '../../pdm/places';
import { findRepeats } from '../../pdm/repeats';
import type { InterviewGroup } from '../../pdm/places';
import type { PdmFormId } from '../../pdm/types';
import type { PdmResponse } from '../../services/pdm/pdmService';
import { Interviewer } from './Interviewer';
import { PdmSummary } from './PdmSummary';
import { fillMonths, type MonthCount } from './MonthChart';

export type PdmListState = ReturnType<typeof useAsyncData<PdmResponse[]>>;

const shortDay = (key: string) => formatDayKey(key).replace(/, \d{4}$/, '');

/** One interview in a group: what the group doesn't already say. */
function InterviewRow({ r, by, showForm, repeat }: { r: PdmResponse; by: 'place' | 'day'; showForm?: boolean; repeat?: boolean }) {
  const place = placeLabel(r.place) || NO_PLACE_LABEL;
  const title = by === 'place' ? `${shortDay(manilaDayKey(r.interviewedAt))}, ${formatTime(r.interviewedAt)}` : place;
  const meta = [showForm ? pdmForm(r.form)?.short : null, by === 'day' ? formatTime(r.interviewedAt) : null].filter(Boolean).join(' · ');
  return (
    <li>
      <Link to={`/pdm/i/${r.id}`} className="tap group flex items-center gap-3 rounded-lg px-3 py-2.5 transition hover:bg-surface-raised">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{title}</span>
          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Interviewer id={r.enumeratorId} name={r.enumeratorName} />
            {meta && <span className="truncate text-xs text-ink-soft">{meta}</span>}
          </span>
        </span>
        {repeat && (
          <span className="shrink-0 rounded-full bg-status-low/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-status-low" title="Same barangay and household answers as another interview">
            Possible repeat
          </span>
        )}
        {r.endedEarly && <span className="shrink-0 rounded-full bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-semibold text-ink-soft">{r.endedEarly}</span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );
}

/** Interviews in folding groups, by barangay or by day, each with how many were interviewed. */
export function InterviewGroups({
  rows,
  by,
  showForm,
  onSummary,
  repeats,
}: {
  rows: PdmResponse[];
  by: 'place' | 'day';
  showForm?: boolean;
  onSummary?: (g: InterviewGroup) => void;
  /** Interviews that look like the same household as another (tagged). */
  repeats?: Map<string, PdmResponse[]>;
}) {
  const groups = useMemo(() => groupInterviews(rows, by), [rows, by]);
  const Icon = by === 'place' ? MapPin : CalendarDays;
  return (
    <ul className="flex flex-col gap-2.5">
      {groups.map((g, i) => {
        const days = by === 'place' ? [...new Set(g.rows.map((r) => manilaDayKey(r.interviewedAt)))].sort() : [];
        const places = by === 'day' ? new Set(g.rows.map((r) => placeKey(r.place))).size : 0;
        const sub =
          by === 'place'
            ? days.length === 1
              ? shortDay(days[0])
              : `${shortDay(days[0])} to ${shortDay(days[days.length - 1])}`
            : `${places === 1 ? '1 barangay' : `${formatNumber(places)} barangays`}`;
        return (
          <li key={g.key}>
            <details className="tile group" open={groups.length <= 3 || i === 0}>
              <summary className="tap flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 [&::-webkit-details-marker]:hidden">
                <Icon className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug text-ink">{g.label}</span>
                  <span className="block text-xs text-ink-soft">{sub}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-lg font-semibold leading-none tabular-nums text-ink">{formatNumber(g.rows.length)}</span>
                  <span className="text-[0.6875rem] text-ink-soft">interviewed</span>
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="flex flex-col border-t border-line p-1.5">
                {g.rows.map((r) => (
                  <InterviewRow key={r.id} r={r} by={by} showForm={showForm} repeat={repeats?.has(r.id)} />
                ))}
              </ul>
              {onSummary && (
                <div className="border-t border-line px-4 py-2.5">
                  <button type="button" className="link" onClick={() => onSummary(g)}>
                    See the summary for {by === 'place' ? g.label : shortDay(g.key)}
                  </button>
                </div>
              )}
            </details>
          </li>
        );
      })}
    </ul>
  );
}

/** A count with its own colour and icon, so the four can be told apart at a glance. */
function Tile({ n, label, note, icon: Icon, tone }: { n: number; label: string; note?: string; icon: LucideIcon; tone: string }) {
  return (
    <div className="tile flex items-start gap-3 px-4 py-3">
      <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone}`} aria-hidden>
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-semibold leading-tight tabular-nums text-ink">{formatNumber(n)}</span>
        <span className="block text-xs font-semibold text-ink-soft">{label}</span>
        {note && <span className="mt-0.5 block text-[0.6875rem] leading-snug text-muted">{note}</span>}
      </span>
    </div>
  );
}

/**
 * pdm.read: every interview of one form, narrowed by barangay and date, as a summary per question
 * or as interviews grouped by barangay or day, with how many were interviewed; and the Excel download.
 */
export function PdmResults({ list }: { list: PdmListState }) {
  const [params, setParams] = useSearchParams();
  const formId = (pdmForm(params.get('form') ?? '')?.id ?? 'assistance') as PdmFormId;
  const form = pdmForm(formId)!;
  const tab = params.get('tab') === 'list' ? 'list' : 'summary';
  const by = params.get('by') === 'day' ? 'day' : 'place';
  const brgy = params.get('brgy');
  const day = params.get('day') ?? '';
  const sec = params.get('sec') ?? 'overview';
  const onlyRepeats = params.get('rep') === '1';
  const set = (patch: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) v === null ? next.delete(k) : next.set(k, v);
        return next;
      },
      { replace: true },
    );

  const formRows = useMemo(() => (list.data ?? []).filter((r) => r.form === formId), [list.data, formId]);
  const repeats = useMemo(() => findRepeats(formRows), [formRows]);
  const inPlace = (r: PdmResponse) => brgy === null || placeKey(r.place) === brgy;
  const today = todayKey();
  const onDay = (r: PdmResponse) => inWhen(day, manilaDayKey(r.interviewedAt), today);
  // Each list counts what the other filter leaves, so the numbers in it are what you'd get.
  const placeOptions = groupInterviews(formRows.filter(onDay), 'place');
  const placeRows = formRows.filter(inPlace);
  const dayOptions = groupInterviews(placeRows, 'day');
  const monthOptions = [...new Set(dayOptions.map((g) => g.key.slice(0, 7)))].map((m) => ({ key: m, n: placeRows.filter((r) => manilaDayKey(r.interviewedAt).startsWith(m)).length }));
  const countWhen = (w: string) => placeRows.filter((r) => inWhen(w, manilaDayKey(r.interviewedAt), today)).length;
  const whenText = day ? whenLabel(day, today) : '';
  const months = (() => {
    const m = new Map<string, MonthCount>();
    for (const r of placeRows) {
      const key = manilaDayKey(r.interviewedAt).slice(0, 7);
      const c = m.get(key) ?? { key, n: 0, completed: 0 };
      c.n++;
      if (!r.endedEarly) c.completed++;
      m.set(key, c);
    }
    return fillMonths(m, today.slice(0, 7));
  })();
  // A month is "in" the time filter when any of its days are.
  const monthInWhen = (key: string) => !day || (/^\d{4}-\d{2}-\d{2}$/.test(day) ? day.startsWith(key) : day === 'today' ? today.startsWith(key) : inWhen(day, `${key}-01`, today) || inWhen(day, `${key}-28`, today));
  const shown = formRows.filter((r) => inPlace(r) && onDay(r));
  const repeatsShown = shown.filter((r) => repeats.has(r.id)).length;
  const rows = onlyRepeats ? shown.filter((r) => repeats.has(r.id)) : shown;
  const filtered = brgy !== null || !!day;
  const ended = rows.filter((r) => r.endedEarly);
  const reasons = new Map<string, number>();
  for (const r of ended) reasons.set(r.endedEarly!, (reasons.get(r.endedEarly!) ?? 0) + 1);
  const barangays = new Set(rows.map((r) => placeKey(r.place)).filter(Boolean)).size;
  const brgyLabel = brgy === null ? '' : brgy === '' ? NO_PLACE_LABEL : (placeOptions.find((g) => g.key === brgy)?.label ?? brgy);

  const download = () => {
    const parts = ['PDM', form.short, brgyLabel, day ? whenText.replace(/[(),]/g, '') : today].filter(Boolean);
    downloadCsv(`${parts.join(' ')}.csv`, pdmCsv(form, rows));
  };

  return (
    <section className="flex flex-col gap-4" aria-labelledby="pdm-results">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="pdm-results" className="flex flex-1 items-center gap-2 text-base font-semibold text-ink">
          Results {dataSource === 'mock' && <SampleBadge />}
        </h2>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button type="button" className="btn-ghost flex-1 gap-2 sm:flex-none" onClick={download} disabled={!rows.length} title="Download every answer for Excel">
            <Download className="h-4 w-4" aria-hidden /> Excel
          </button>
          {rows.length > 0 && (
            <ReportButtons
              className="flex-[2] sm:flex-none"
              build={() =>
                pdmReport({
                  form,
                  rows,
                  where: brgyLabel || 'All barangays',
                  when: whenText || 'All time',
                  today,
                  months: months.filter((m) => monthInWhen(m.key)),
                  byPlace: brgy === null ? groupInterviews(rows, 'place') : null,
                })
              }
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-sunken p-1" role="group" aria-label="Form">
        {PDM_FORMS.map((f) => {
          const on = f.id === formId;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={on}
              className={`flex min-h-14 flex-col justify-center rounded-xl px-3 py-2 text-left transition ${on ? 'bg-burgundy-500 text-cloud shadow' : 'text-ink-soft hover:bg-surface-raised hover:text-ink'}`}
              onClick={() => set({ form: f.id, brgy: null, day: null, sec: null, rep: null })}
            >
              <span className="text-sm font-semibold leading-tight">{f.short}</span>
              <span className={`text-xs tabular-nums ${on ? 'text-cloud/80' : 'text-muted'}`}>{formatNumber((list.data ?? []).filter((r) => r.form === f.id).length)} interviews</span>
            </button>
          );
        })}
      </div>

      {list.status === 'loading' ? (
        <Skeleton className="h-64" />
      ) : list.status === 'error' ? (
        <LoadError message={list.error.message} onRetry={list.refresh} />
      ) : !formRows.length ? (
        <EmptyState icon={ClipboardCheck} title="No interviews yet">
          Interviews with the {form.short} form show here once they’re sent.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                <MapPin className="h-3.5 w-3.5" aria-hidden /> Barangay
              </span>
              <select className="field" value={brgy ?? '*'} onChange={(e) => set({ brgy: e.target.value === '*' ? null : e.target.value, sec: null })}>
                <option value="*">All barangays ({formatNumber(placeOptions.reduce((n, g) => n + g.rows.length, 0))})</option>
                {brgy !== null && !placeOptions.some((g) => g.key === brgy) && <option value={brgy}>{brgyLabel} (0)</option>}
                {placeOptions.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label} ({formatNumber(g.rows.length)})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden /> When
              </span>
              <select className="field" value={day} onChange={(e) => set({ day: e.target.value || null, sec: null })}>
                <option value="">All time ({formatNumber(placeRows.length)})</option>
                <option value="today">Today ({formatNumber(countWhen('today'))})</option>
                <option value="month">This month ({formatNumber(countWhen('month'))})</option>
                <option value="year">This year ({formatNumber(countWhen('year'))})</option>
                {day && !['today', 'month', 'year'].includes(day) && !dayOptions.some((g) => g.key === day) && !monthOptions.some((m) => m.key === day) && (
                  <option value={day}>{whenText} (0)</option>
                )}
                {monthOptions.length > 0 && (
                  <optgroup label="Month">
                    {monthOptions.map((m) => (
                      <option key={m.key} value={m.key}>
                        {formatMonthKey(m.key)} ({formatNumber(m.n)})
                      </option>
                    ))}
                  </optgroup>
                )}
                {dayOptions.length > 0 && (
                  <optgroup label="Day">
                    {dayOptions.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label} ({formatNumber(g.rows.length)})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
          </div>
          <p className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
            <span>
              Showing <span className="font-semibold text-ink">{formatNumber(rows.length)}</span> {rows.length === 1 ? 'interview' : 'interviews'} · {brgyLabel || 'all barangays'} ·{' '}
              {whenText ? whenText.charAt(0).toLowerCase() + whenText.slice(1) : 'all time'}
            </span>
            {filtered && (
              <button type="button" className="link text-xs" onClick={() => set({ brgy: null, day: null, sec: null })}>
                <X className="h-3.5 w-3.5" aria-hidden /> Show all
              </button>
            )}
          </p>

          {repeatsShown > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-status-low/40 bg-status-low/10 px-4 py-3 text-sm">
              <Copy className="h-4 w-4 shrink-0 text-status-low" aria-hidden />
              <p className="min-w-0 flex-1 text-ink">
                {onlyRepeats ? (
                  <>Showing only the {formatNumber(repeatsShown)} possible repeats.</>
                ) : (
                  <>
                    <span className="font-semibold">{formatNumber(repeatsShown)} interviews may be the same household twice:</span> same barangay and household answers.
                  </>
                )}{' '}
                <span className="text-ink-soft">Open them to compare, and delete the extra one.</span>
              </p>
              <button type="button" className="chip min-h-9" aria-pressed={onlyRepeats} onClick={() => set(onlyRepeats ? { rep: null } : { rep: '1', tab: 'list' })}>
                {onlyRepeats ? 'Show all interviews' : 'Show them'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile n={rows.length} label="Interviewed" icon={Users} tone="bg-uplift/15 text-uplift" />
            <Tile n={rows.length - ended.length} label="Completed" icon={CircleCheck} tone="bg-status-in/15 text-status-in" />
            <Tile n={ended.length} label="Ended early" note={[...reasons].map(([k, v]) => `${k}: ${v}`).join(', ') || undefined} icon={CircleX} tone="bg-status-out/15 text-status-out" />
            <Tile n={barangays} label={barangays === 1 ? 'Barangay' : 'Barangays'} icon={MapPin} tone="bg-burgundy-500/15 text-burgundy-400" />
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-sunken p-1" role="tablist" aria-label="View">
            {(['summary', 'list'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${tab === t ? 'bg-surface-raised text-ink shadow' : 'text-ink-soft hover:text-ink'}`}
                onClick={() => set({ tab: t === 'summary' ? null : t })}
              >
                {t === 'summary' ? <BarChart3 className="h-4 w-4" aria-hidden /> : <List className="h-4 w-4" aria-hidden />}
                {t === 'summary' ? 'Charts' : 'Interviews'}
              </button>
            ))}
          </div>

          {!rows.length ? (
            <EmptyState icon={ClipboardCheck} title="No interviews match">
              Nothing for {[brgyLabel, whenText].filter(Boolean).join(', ')}. Pick another barangay or time.
            </EmptyState>
          ) : tab === 'summary' ? (
            <PdmSummary
              form={form}
              rows={rows}
              section={sec}
              onSection={(s) => set({ sec: s === 'overview' ? null : s })}
              byPlace={brgy === null ? groupInterviews(rows, 'place') : null}
              onPlace={(key) => set({ brgy: key })}
              byMonth={{ months, inFilter: monthInWhen, onPick: (key) => set({ day: day === key ? null : key }) }}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Group interviews by">
                <span className="text-xs font-semibold text-ink-soft">Group by</span>
                <button type="button" className="chip min-h-9" aria-pressed={by === 'place'} onClick={() => set({ by: null })}>
                  <MapPin className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Barangay
                </button>
                <button type="button" className="chip min-h-9" aria-pressed={by === 'day'} onClick={() => set({ by: 'day' })}>
                  <CalendarDays className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Date
                </button>
              </div>
              <InterviewGroups
                rows={rows}
                by={by}
                repeats={repeats}
                onSummary={(g) => {
                  set(by === 'place' ? { brgy: g.key, tab: null, sec: null } : { day: g.key, tab: null, sec: null });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
