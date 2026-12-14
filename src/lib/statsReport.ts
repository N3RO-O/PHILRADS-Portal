import { topDonors } from './donors';
import { reportFileName, share, type Report, type ReportBlock } from './report/types';
import type { Bucket } from './statsWhen';
import { PROGRAMS, siteKey, type ProgramActivity } from '../services/activities/types';

const n = (v: number) => v.toLocaleString('en-PH');
const peso = (v: number) => `₱${Math.round(v).toLocaleString('en-PH')}`;
const people = (l: ProgramActivity[]) => l.reduce((t, a) => t + (a.individualsServed ?? 0), 0);
const hh = (l: ProgramActivity[]) => l.reduce((t, a) => t + (a.householdsServed ?? 0), 0);
const money = (l: ProgramActivity[]) => l.reduce((t, a) => t + (a.funding ?? 0), 0);

/**
 * The Statistics report for Word or PDF: the key figures, projects over time, by category, the top
 * locations and (for administrators and coordinators) donors, then every project in a table.
 */
export function statsReport({
  list,
  when,
  category,
  search,
  today,
  step,
  buckets,
  withFunding,
}: {
  /** The projects in the view, newest first. */
  list: ProgramActivity[];
  when: string;
  category: string;
  search: string;
  today: string;
  step: 'year' | 'month' | 'day';
  buckets: Bucket[];
  withFunding: boolean;
}): Report {
  const done = list.filter((a) => a.status !== 'scheduled');
  const places = new Set(done.filter((a) => a.lat !== null).map((a) => siteKey({ lat: a.lat!, lng: a.lng! }))).size;
  const funded = done.filter((a) => a.funding !== null);
  const blocks: ReportBlock[] = [];

  if (buckets.length > 1) {
    const shown = buckets.length > 36 ? buckets.slice(-36) : buckets;
    blocks.push({
      title: `Projects by ${step}`,
      note: buckets.length > shown.length ? `The last ${shown.length} ${step}s.` : undefined,
      chart: { kind: 'column', items: shown.map((b) => ({ label: b.label, value: b.list.length })) },
      table: {
        head: [step === 'year' ? 'Year' : step === 'month' ? 'Month' : 'Day', 'Projects', 'People', ...(withFunding ? ['Amount'] : [])],
        right: withFunding ? [1, 2, 3] : [1, 2],
        rows: shown.filter((b) => b.list.length).map((b) => [b.name, n(b.list.length), n(people(b.list)), ...(withFunding ? [money(b.list) ? peso(money(b.list)) : '—'] : [])]),
      },
    });
  }

  const cats = PROGRAMS.map((p) => ({ p, l: done.filter((a) => a.program === p.key) })).filter((c) => c.l.length);
  if (cats.length) {
    blocks.push({
      title: 'By category',
      chart: { kind: 'pie', items: cats.map((c) => ({ label: c.p.label, value: c.l.length, color: c.p.color })) },
      table: {
        head: ['Category', 'Projects', 'Share', 'Households', 'People', ...(withFunding ? ['Amount'] : [])],
        right: withFunding ? [1, 2, 3, 4, 5] : [1, 2, 3, 4],
        rows: cats.map((c) => [c.p.label, n(c.l.length), share(c.l.length, done.length), n(hh(c.l)), n(people(c.l)), ...(withFunding ? [money(c.l) ? peso(money(c.l)) : '—'] : [])]),
      },
    });
  }

  const sites = new Map<string, ProgramActivity[]>();
  for (const a of done) sites.set(a.site, [...(sites.get(a.site) ?? []), a]);
  const topSites = [...sites.entries()].sort((x, y) => people(y[1]) - people(x[1]) || y[1].length - x[1].length);
  if (topSites.length) {
    blocks.push({
      title: 'Top locations',
      note: topSites.length > 10 ? `The ten that reached the most people, of ${n(topSites.length)} locations.` : undefined,
      chart: { kind: 'bar', items: topSites.slice(0, 10).map(([s, l]) => ({ label: s, value: people(l) })) },
      table: { head: ['Location', 'Projects', 'People'], right: [1, 2], rows: topSites.slice(0, 10).map(([s, l]) => [s, n(l.length), n(people(l))]) },
    });
  }

  if (withFunding) {
    const donors = topDonors(done, 'funding').slice(0, 10);
    if (donors.length)
      blocks.push({
        title: 'Top donors',
        note: 'Where a project names several donors, its amount is split evenly between them.',
        chart: { kind: 'bar', items: donors.map((d) => ({ label: d.name, value: Math.round(d.funding) })), format: (v) => peso(v) },
        table: { head: ['Donor or funder', 'Projects', 'Amount'], right: [1, 2], rows: donors.map((d) => [d.name, n(d.activities), d.funding ? peso(d.funding) : '—']) },
      });
  }

  const filters = [when, category, search && `matching “${search}”`].filter(Boolean).join(' · ');
  return {
    title: 'PHILRADS projects report',
    subtitle: `${filters} · made ${new Date(`${today}T12:00:00`).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}`,
    stats: [
      { label: 'Projects', value: n(done.length) },
      { label: 'People reached', value: n(people(done)) },
      { label: 'Households reached', value: n(hh(done)) },
      { label: 'Places', value: n(places) },
      ...(withFunding ? [{ label: `Donations (${n(funded.length)} projects)`, value: peso(money(funded)) }] : []),
    ],
    fileName: reportFileName(`PHILRADS projects ${when === 'All time' ? '' : when}`, today),
    parts: [
      { blocks },
      {
        heading: 'Projects',
        blocks: [
          {
            title: `${n(list.length)} ${list.length === 1 ? 'project' : 'projects'}`,
            table: {
              head: ['Date', 'Project', 'Category', 'Location', 'Beneficiaries', ...(withFunding ? ['Donor / funder', 'Amount'] : [])],
              right: withFunding ? [6] : [],
              rows: list.map((a) => [
                a.dateLabel,
                a.status === 'scheduled' ? `${a.activity} (scheduled)` : a.activity,
                PROGRAMS.find((p) => p.key === a.program)?.short ?? a.program,
                a.site,
                [a.householdsServed !== null && `${n(a.householdsServed)} households`, a.individualsServed !== null && `${n(a.individualsServed)} people`].filter(Boolean).join(', ') || (a.servedNote ?? '—'),
                ...(withFunding ? [a.donors ?? '—', a.funding !== null ? peso(a.funding) : '—'] : []),
              ]),
            },
          },
        ],
      },
    ],
  };
}
