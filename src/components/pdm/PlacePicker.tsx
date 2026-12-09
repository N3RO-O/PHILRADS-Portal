import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { pickKey, streetKey } from '../../pdm/logic';
import type { Answer, Answers, Question } from '../../pdm/types';
import psgc from '../../pdm/psgc/areas.json';

type Area = { code: string; name: string; kind: 'province' | 'area' | 'city'; towns: number; barangays: number };
type Towns = [town: string, barangays: string[]][];

const AREAS = psgc.areas as Area[];
// Each province's towns and barangays load when it's picked (and are kept on the phone for offline use).
const loaders = import.meta.glob<Towns>('../../pdm/psgc/areas/*.json', { import: 'default' });
const loadTowns = (code: string) => loaders[`../../pdm/psgc/areas/${code}.json`]?.() ?? Promise.resolve([] as Towns);

/** For searching: no case, no accents (Parañaque = paranaque), single spaces. */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const areaLabel = (a: Area) => (a.kind === 'city' ? `${a.name} (city)` : a.name);

/** "Sua, Malinao, Albay"; a city outside a province is just "Barangay, City". */
export function placeWords(area: Area, town: string, barangay: string) {
  if (area.kind === 'city') return `${barangay}, ${town}`;
  return `${barangay}, ${town}, ${area.kind === 'area' && /Metro Manila/.test(area.name) ? 'Metro Manila' : area.name}`;
}

/** A dropdown you can type in: tap to open, type to narrow, tap a name. */
function SearchSelect({
  label,
  value,
  options,
  onPick,
  placeholder,
  disabled,
  loading,
}: {
  label: string;
  value: string;
  options: string[];
  onPick: (v: string) => void;
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // Long lists show the first 300; typing narrows them.
  const [shown, more] = useMemo(() => {
    const f = fold(q);
    const list = f ? options.filter((o) => fold(o).includes(f)) : options;
    return [list.slice(0, 300), list.length > 300] as const;
  }, [q, options]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const pick = (v: string) => {
    onPick(v);
    setOpen(false);
    setQ('');
  };

  return (
    <div ref={box} className="relative flex flex-col gap-1.5">
      <span id={`${id}-l`} className="text-xs font-semibold text-ink-soft">
        {label}
      </span>
      <button
        type="button"
        className="field flex min-h-12 items-center gap-2 text-left disabled:opacity-50"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-l ${id}-v`}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <span id={`${id}-v`} className={`min-w-0 flex-1 truncate ${value ? 'text-ink' : 'text-muted'}`}>
          {loading ? 'Loading…' : value || placeholder}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-40 mt-1 flex flex-col overflow-hidden rounded-xl border border-line bg-surface-raised shadow-2xl shadow-black/50">
          <label className="flex items-center gap-2 border-b border-line px-3">
            <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            <input
              ref={input}
              className="min-h-11 w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
              placeholder={`Search ${label.toLowerCase()}`}
              aria-label={`Search ${label.toLowerCase()}`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && shown[0]) {
                  e.preventDefault();
                  pick(shown[0]);
                } else if (e.key === 'Escape') setOpen(false);
              }}
            />
          </label>
          <ul role="listbox" aria-labelledby={`${id}-l`} className="max-h-64 overflow-y-auto overscroll-contain p-1">
            {shown.map((o) => (
              <li key={o} role="option" aria-selected={o === value}>
                <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-surface-sunken" onClick={() => pick(o)}>
                  <span className="min-w-0 flex-1">{o}</span>
                  {o === value && <Check className="h-4 w-4 shrink-0 text-uplift" aria-hidden />}
                </button>
              </li>
            ))}
            {!shown.length && <li className="px-3 py-3 text-sm text-muted">No match. Check the spelling, or type the place below.</li>}
            {more && <li className="px-3 py-2 text-xs text-muted">Type to see more.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * The barangay, picked from the Philippine Standard Geographic Code: province (or Metro Manila, or
 * a city outside a province), then city or municipality, then barangay. A barangay that isn't in
 * the list can be typed instead. With `street`, an optional purok, zone or street under it.
 */
export function PlacePicker({ q, answers, set }: { q: Extract<Question, { kind: 'place' }>; answers: Answers; set: (id: string, v: Answer | undefined) => void }) {
  const text = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
  const saved = typeof answers[pickKey(q)] === 'string' ? (answers[pickKey(q)] as string).split('|') : null;
  // Typed by hand: an older interview, or a place not in the list.
  const [typing, setTyping] = useState(!!text && !saved);
  const [areaCode, setAreaCode] = useState(saved?.[0] ?? '');
  const [town, setTown] = useState(saved?.[1] ?? '');
  const [towns, setTowns] = useState<Towns | null>(null);
  const area = AREAS.find((a) => a.code === areaCode);

  useEffect(() => {
    if (!areaCode) return setTowns(null);
    let live = true;
    setTowns(null);
    loadTowns(areaCode)
      .then((t) => live && setTowns(t))
      .catch(() => live && setTowns([]));
    return () => {
      live = false;
    };
  }, [areaCode]);

  // A city outside a province has one town: itself.
  useEffect(() => {
    if (towns?.length === 1 && !town) setTown(towns[0][0]);
  }, [towns, town]);

  const clearPick = () => {
    set(q.id, undefined);
    set(pickKey(q), undefined);
  };
  const barangays = towns?.find(([t]) => t === town)?.[1] ?? [];
  const barangay = saved && saved[0] === areaCode && saved[1] === town ? saved[2] : '';

  return (
    <div className="flex flex-col gap-3">
      {typing ? (
        <div className="flex flex-col gap-1.5">
          <input
            className="field"
            aria-label={`${q.label} (typed)`}
            value={text}
            onChange={(e) => {
              set(q.id, e.target.value || undefined);
              set(pickKey(q), undefined);
            }}
            maxLength={200}
            placeholder="Barangay, city or municipality, province"
          />
          <button
            type="button"
            className="link self-start text-xs"
            onClick={() => {
              setTyping(false);
              clearPick();
            }}
          >
            Pick from the list instead
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <SearchSelect
              label="Province"
              value={area ? areaLabel(area) : ''}
              options={AREAS.map(areaLabel)}
              placeholder="Pick the province"
              onPick={(label) => {
                const a = AREAS.find((x) => areaLabel(x) === label);
                if (!a || a.code === areaCode) return;
                setAreaCode(a.code);
                setTown('');
                clearPick();
              }}
            />
            <SearchSelect
              label="City or municipality"
              value={town}
              options={(towns ?? []).map(([t]) => t)}
              placeholder={area ? 'Pick the city or municipality' : 'Pick the province first'}
              disabled={!area}
              loading={!!area && !towns}
              onPick={(t) => {
                if (t === town) return;
                setTown(t);
                clearPick();
              }}
            />
            <SearchSelect
              label="Barangay"
              value={barangay}
              options={barangays}
              placeholder={town ? 'Pick the barangay' : 'Pick the city or municipality first'}
              disabled={!town}
              onPick={(b) => {
                if (!area) return;
                set(q.id, placeWords(area, town, b));
                set(pickKey(q), `${area.code}|${town}|${b}`);
              }}
            />
          </div>
          {text && barangay && <p className="text-xs text-ink-soft">Saved as: {text}</p>}
          <button
            type="button"
            className="link self-start text-xs"
            onClick={() => {
              setTyping(true);
              set(pickKey(q), undefined);
            }}
          >
            Not in the list? Type it instead
          </button>
        </>
      )}
      {q.street && (
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-soft">
          Purok, zone or street (optional)
          <input
            className="field font-normal"
            value={(answers[streetKey(q)] as string) ?? ''}
            onChange={(e) => set(streetKey(q), e.target.value || undefined)}
            maxLength={200}
            placeholder="e.g. Purok 3, Rizal St."
          />
        </label>
      )}
    </div>
  );
}
