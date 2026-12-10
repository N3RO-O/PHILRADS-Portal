/**
 * Made-up PDM interviews for sample mode: a few hundred over the past fifteen months, in several
 * Albay barangays, by five enumerators. Every interview follows the form's own skip rules (only the
 * questions that would be asked are answered), and each question leans towards some answers, so the
 * charts differ from question to question and from month to month.
 *
 * The same numbers come out every time (a fixed seed), apart from the dates, which count back from
 * today so "this month" always has interviews in it.
 */
import { endReason, pickKey, planFor } from './logic';
import { ASSISTANCE_FORM } from './assistanceForm';
import { SHELTER_FORM } from './shelterForm';
import type { Answer, Answers, PdmForm, Question } from './types';
import type { PdmResponse } from '../services/pdm/pdmService';

/** A small fixed-seed random number generator (mulberry32). */
function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// Real barangays (PSGC), so the place picker shows them as picked from the list.
const PLACES: [code: string, town: string, barangay: string, province: string][] = [
  ['0500500000', 'City of Tabaco', 'San Lorenzo', 'Albay'],
  ['0500500000', 'City of Tabaco', 'Bacolod', 'Albay'],
  ['0500500000', 'City of Tabaco', 'Tagoytoy', 'Albay'],
  ['0500500000', 'Malinao', 'Soa', 'Albay'],
  ['0500500000', 'Malinao', 'Balading', 'Albay'],
  ['0500500000', 'Tiwi', 'Bolo', 'Albay'],
  ['0500500000', 'Bacacay', 'Cawayan', 'Albay'],
  ['0500500000', 'Malilipot', 'San Roque', 'Albay'],
];
const ENUMERATORS = ['Maria Santos', 'Jun Reyes', 'Ana Dela Cruz', 'Rico Bautista', 'Liza Villanueva'];
const NAMES = ['Rosa Mendoza', 'Pedro Garcia', 'Elena Ramos', 'Jose Flores', 'Carmen Aquino', 'Ramon Castillo', 'Luz Navarro', 'Ben Torres'];
const TEXTS = [
  'It helped us right after the typhoon.',
  'The roofing sheets kept the rain out.',
  'We used the cash for food and school needs.',
  'The solar light helps the children study at night.',
  'Please give earlier notice of the distribution.',
  'The kit was complete and easy to use.',
];

export function sampleInterviews(count = { assistance: 180, shelter: 140 }): PdmResponse[] {
  const rand = seeded(20261210);
  const pickOne = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  // Each question gets its own lean: some answers much more common than others.
  const leans = new Map<string, number[]>();
  const leanFor = (id: string, n: number) => {
    let w = leans.get(id);
    if (!w) {
      w = Array.from({ length: n }, () => 0.5 + rand() ** 2 * 3);
      leans.set(id, w);
    }
    return w;
  };
  const weighted = <T,>(id: string, xs: T[]) => {
    const w = leanFor(id, xs.length);
    let r = rand() * w.reduce((s, x) => s + x, 0);
    for (let i = 0; i < xs.length; i++) if ((r -= w[i]) <= 0) return xs[i];
    return xs[xs.length - 1];
  };

  function answerFor(q: Question, a: Answers, place: (typeof PLACES)[number]): Answer | undefined {
    if (q.kind === 'place') {
      a[pickKey(q)] = `${place[0]}|${place[1]}|${place[2]}`;
      return `${place[2]}, ${place[1]}, ${place[3]}`;
    }
    if (q.kind === 'text') {
      if (a.consent === 'no') return 'Busy taking care of a sick child.';
      if (q.id === 'name') return rand() < 0.6 ? pickOne(NAMES) : undefined;
      if (/purok/i.test(q.id)) return `Purok ${1 + Math.floor(rand() * 7)}`;
      return rand() < 0.55 ? pickOne(TEXTS) : undefined;
    }
    if (q.kind === 'grid') {
      const out: Record<string, string> = {};
      for (const r of q.rows) out[r.id] = rand() < 0.82 ? q.cols[0].value : weighted(`${q.id}.${r.id}`, q.cols).value;
      return out;
    }
    // Choices: leave "Others" and answers that end the interview rare.
    const usual = q.choices.filter((c) => !c.other && !c.ends);
    const ending = q.choices.filter((c) => c.ends);
    if (q.kind === 'single') {
      if (ending.length && rand() < 0.04) return ending[0].value;
      return weighted(q.id, usual.length ? usual : q.choices).value;
    }
    const plain = usual.filter((c) => !c.none);
    const none = usual.find((c) => c.none);
    if (none && rand() < 0.18) return [none.value];
    const k = 1 + Math.floor(rand() * Math.min(3, plain.length));
    const set = new Set<string>();
    for (let i = 0; i < k * 3 && set.size < k; i++) set.add(weighted(q.id, plain).value);
    return [...set];
  }

  function interview(form: PdmForm, i: number): PdmResponse {
    // More interviews lately: days back from today, bunched towards the present.
    const daysBack = Math.floor(rand() ** 1.6 * 450);
    const at = new Date(Date.now() - daysBack * 86_400_000 - Math.floor(rand() * 9) * 3_600_000);
    const place = PLACES[Math.floor(rand() ** 1.3 * PLACES.length)];
    const a: Answers = {};
    a.consent = rand() < 0.04 ? 'no' : 'yes';
    // Answer the next question still to be asked until none are left (skips follow the answers).
    const left = new Set<string>(['consent']);
    for (let guard = 0; guard < 200; guard++) {
      const next = planFor(form, a)
        .steps.flatMap((s) => s.questions)
        .find((q) => !left.has(q.id));
      if (!next) break;
      left.add(next.id);
      const v = answerFor(next, a, place);
      if (v !== undefined) a[next.id] = v;
    }
    const placeAnswer = a[form.placeQuestion];
    return {
      id: `sample-${form.id === 'assistance' ? 'a' : 's'}${i}`,
      form: form.id,
      formVersion: form.version,
      answers: a,
      place: typeof placeAnswer === 'string' ? placeAnswer : null,
      endedEarly: endReason(form, a),
      interviewedAt: at.toISOString(),
      enumeratorId: 'sample',
      enumeratorName: ENUMERATORS[Math.floor(rand() ** 1.2 * ENUMERATORS.length)],
    };
  }

  const out: PdmResponse[] = [];
  for (let i = 0; i < count.assistance; i++) out.push(interview(ASSISTANCE_FORM, i));
  for (let i = 0; i < count.shelter; i++) out.push(interview(SHELTER_FORM, i));
  return out;
}
