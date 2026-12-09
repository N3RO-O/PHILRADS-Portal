import type { SupabaseClient } from '@supabase/supabase-js';
import { idbGet, idbPut } from '../../lib/idb';
import type { Answers, PdmFormId } from '../../pdm/types';

/** One finished interview. Its id is made on the phone, so sending it twice never makes two. */
export interface PdmResponse {
  id: string;
  form: PdmFormId;
  formVersion: number;
  answers: Answers;
  /** Barangay (from the form's place question), for lists and filters. */
  place: string | null;
  /** Why it ended before the last question ("Did not agree to take part"), or null. */
  endedEarly: string | null;
  /** When the enumerator finished it on the phone (not when it reached the server). */
  interviewedAt: string;
  enumeratorId: string | null;
  enumeratorName: string;
  /** The last correction after it was sent: when, and by whom. */
  editedAt?: string | null;
  editedByName?: string | null;
}

export interface PdmService {
  /** Interviews this person may see: all of them with pdm.read, otherwise their own. Newest first. */
  list(): Promise<PdmResponse[]>;
  /** Save one interview. Sending the same one again does nothing. */
  submit(r: PdmResponse): Promise<void>;
  /** Save corrected answers to an interview already sent. */
  update(r: PdmResponse): Promise<void>;
  remove(id: string): Promise<void>;
}

/** No connection: the interview waits on the phone. */
export class PdmOfflineError extends Error {
  constructor() {
    super('You’re offline.');
    this.name = 'PdmOfflineError';
  }
}

const offline = (message: string) => !navigator.onLine || /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(message);

interface Row {
  id: string;
  form: PdmFormId;
  form_version: number;
  answers: Answers;
  place: string | null;
  ended_early: string | null;
  interviewed_at: string;
  enumerator_id: string | null;
  enumerator_name: string;
  edited_at: string | null;
  edited_by_name: string | null;
}

const fromRow = (r: Row): PdmResponse => ({
  id: r.id,
  form: r.form,
  formVersion: r.form_version,
  answers: r.answers ?? {},
  place: r.place,
  endedEarly: r.ended_early,
  interviewedAt: r.interviewed_at,
  enumeratorId: r.enumerator_id,
  enumeratorName: r.enumerator_name,
  editedAt: r.edited_at,
  editedByName: r.edited_by_name,
});

export function createSupabasePdmService(db: SupabaseClient): PdmService {
  return {
    async list() {
      const all: PdmResponse[] = [];
      // In pages of 1000 (the API's limit), so a big monitoring round isn't cut short.
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db
          .from('pdm_responses')
          .select('id, form, form_version, answers, place, ended_early, interviewed_at, enumerator_id, enumerator_name, edited_at, edited_by_name')
          .order('interviewed_at', { ascending: false })
          // Same-second interviews stay in one order, so a page boundary can't show one twice.
          .order('id', { ascending: true })
          .range(from, from + 999);
        if (error) throw new Error(offline(error.message) ? 'You’re offline. Interviews show again when you’re back online.' : 'Could not load the interviews.');
        all.push(...(data as Row[]).map(fromRow));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
    async submit(r) {
      if (!navigator.onLine) throw new PdmOfflineError();
      const { error } = await db.from('pdm_responses').insert({
        id: r.id,
        form: r.form,
        form_version: r.formVersion,
        answers: r.answers,
        place: r.place,
        ended_early: r.endedEarly,
        interviewed_at: r.interviewedAt,
        enumerator_name: r.enumeratorName,
      });
      // Already there (sent before, the reply was lost): nothing to do.
      if (error && error.code !== '23505') {
        if (offline(error.message)) throw new PdmOfflineError();
        throw new Error(error.code === '42501' ? 'Your account can’t send PDM interviews. Ask an administrator.' : `The server refused it: ${error.message}`);
      }
    },
    async update(r) {
      if (!navigator.onLine) throw new PdmOfflineError();
      const { data, error } = await db
        .from('pdm_responses')
        .update({ form_version: r.formVersion, answers: r.answers, place: r.place, ended_early: r.endedEarly })
        .eq('id', r.id)
        .select('id');
      if (error) {
        if (offline(error.message)) throw new PdmOfflineError();
        throw new Error(error.code === '42501' ? 'Your account can’t change this interview. Ask an administrator.' : `The server refused it: ${error.message}`);
      }
      if (!data?.length) throw new Error('This interview was deleted, or your account can’t change it.');
    },
    async remove(id) {
      const { error } = await db.from('pdm_responses').delete().eq('id', id);
      if (error) throw new Error(offline(error.message) ? 'You’re offline.' : 'Could not delete the interview.');
    },
  };
}

// ───────────────────────── Sample mode ─────────────────────────

const SAMPLE_KEY = 'philrads.pdm.sample.v1';

/** A few made-up interviews, so the summary has something to show in sample mode. */
function sampleResponses(): PdmResponse[] {
  const places = ['Brgy. San Lorenzo, Tabaco', 'Brgy. Bacolod, Tabaco', 'Brgy. Sua, Malinao', 'Brgy. Tagoytoy, Tabaco'];
  const pick = <T,>(xs: T[], i: number) => xs[i % xs.length];
  const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const out: PdmResponse[] = [];
  for (let i = 0; i < 9; i++) {
    const refused = i === 7;
    const answers: Answers = refused
      ? { consent: 'no', consent_reason: 'Busy taking care of a sick child.' }
      : {
          consent: 'yes',
          d1: pick(places, i),
          d2: pick(['female', 'male', 'female'], i),
          d3: pick(['married', 'single_parent', 'widowed', 'married'], i),
          d4: pick(['18_40', '41_59', '60_up'], i),
          d5: i % 4 === 3 ? 'no' : 'yes',
          ...(i % 4 === 3 ? { d6: 'spouse' } : {}),
          d7: pick(['4_6', '1_3', '7_9'], i),
          d8: i % 3 === 0 ? ['children', 'older'] : ['none'],
          q1: pick([['relief_wash_solar'], ['relief_wash_roof_solar'], ['mpca'], ['shelter_kit', 'roofing']], i),
          q2: 'self',
          q3: i === 2 ? 'no' : 'yes',
          ...(i === 2 ? { q3_detail: 'One solar light did not charge.' } : {}),
          q4: pick(['fully', 'fully', 'partially'], i),
          q5: pick(['on_time', 'on_time', 'too_late'], i),
          q6: i % 3 === 1 ? ['waiting'] : ['none'],
          q7: pick(['fully', 'partially', 'fully', 'not_yet'], i),
          ...(i % 4 === 3 ? { q7_reason: 'Saving the roofing sheets until the rainy season ends.' } : {}),
          q8: ['immediate', 'food'],
          q9: 'no',
          q10: i % 2 ? 'yes' : 'no',
          ...(i % 2 ? { q10_detail: 'Livelihood support.' } : {}),
          q11: pick(['very', 'very', 'somewhat'], i),
          q11_explain: 'It helped us right after the typhoon.',
          q12: 'always',
          q13: 'yes',
          q14: 'yes',
          q15: 'no',
          q16: 'yes',
          q17: 'yes',
          q18: 'no',
          q19: ['type', 'date_place', 'fcm'],
          q20: ['barangay', 'staff'],
          q21: i % 3 ? 'yes' : 'no',
          q22: ['hotline', 'facebook'],
          q23: 'no',
          q25: 'yes',
          q26: ['hotline'],
        };
    out.push({
      id: `sample-a${i}`,
      form: 'assistance',
      formVersion: 1,
      answers,
      place: refused ? null : pick(places, i),
      endedEarly: refused ? 'Did not agree to take part' : null,
      interviewedAt: day(i + 1),
      enumeratorId: 'sample',
      enumeratorName: pick(['Maria Santos', 'Jun Reyes'], i),
    });
  }
  for (let i = 0; i < 6; i++) {
    const answers: Answers = {
      consent: 'yes',
      barangay: pick(['San Lorenzo', 'Bacolod', 'Sua'], i),
      sex: pick(['female', 'male'], i),
      registered: 'yes',
      household: pick(['4_6', '7_9'], i),
      groups: ['children'],
      s1: 'yes',
      s2: 'yes',
      s3: i === 4 ? 'incomplete' : 'complete',
      s4: { rope: 'received', hammer: 'received', umbrella_nails: 'received', common_nails: 'received', hand_saw: i === 4 ? 'not_received' : 'received', tie_wire: 'received', pliers: 'received', crowbar: 'received' },
      s5: 'good',
      s7: 'yes',
      s8: 'no',
      s9: pick(['some', 'all', 'none'], i),
      ...(i % 3 !== 2 ? { s10: ['rope', 'tie_wire', 'umbrella_nails'] } : {}),
      s11: ['secure_roof'],
      s12: pick(['yes', 'partially', 'no'], i),
      ...(i % 3 !== 2 ? { s13: ['rope', 'connections'] } : {}),
      ...(i % 3 !== 0 ? { s14: ['materials'] } : {}),
      s15: 'yes',
      s16: 'yes',
      s17: 'very',
      s18: 'yes',
      s19: pick(['yes', 'somewhat'], i),
      s20: 'Tie the roof to the posts before the typhoon comes.',
      s21: pick(['significantly', 'improved'], i),
      s22: 'yes',
      s23: pick(['yes', 'not_yet'], i),
      s25: pick(['very_satisfied', 'satisfied'], i),
      s26: 'yes',
      s27: 'yes',
      s28: 'yes',
      s31: pick(['light', 'mixed'], i),
      s32: pick(['yes', 'partially', 'no'], i),
    };
    out.push({
      id: `sample-s${i}`,
      form: 'shelter',
      formVersion: 1,
      answers,
      place: answers.barangay as string,
      endedEarly: null,
      interviewedAt: day(i + 2),
      enumeratorId: 'sample',
      enumeratorName: pick(['Jun Reyes', 'Maria Santos'], i),
    });
  }
  return out;
}

export function createMockPdmService(): PdmService {
  const load = (): PdmResponse[] => {
    try {
      const raw = localStorage.getItem(SAMPLE_KEY);
      if (raw) return JSON.parse(raw) as PdmResponse[];
    } catch {
      /* fall through to the samples */
    }
    return sampleResponses();
  };
  const save = (list: PdmResponse[]) => {
    try {
      localStorage.setItem(SAMPLE_KEY, JSON.stringify(list));
    } catch {
      /* sample mode only */
    }
  };
  return {
    async list() {
      return load().sort((a, b) => b.interviewedAt.localeCompare(a.interviewedAt));
    },
    async submit(r) {
      if (!navigator.onLine) throw new PdmOfflineError();
      const list = load();
      if (!list.some((x) => x.id === r.id)) save([r, ...list]);
    },
    async update(r) {
      if (!navigator.onLine) throw new PdmOfflineError();
      const list = load();
      const old = list.find((x) => x.id === r.id);
      if (!old) throw new Error('This interview was deleted, or your account can’t change it.');
      const edited: PdmResponse = { ...old, formVersion: r.formVersion, answers: r.answers, place: r.place, endedEarly: r.endedEarly, editedAt: new Date().toISOString(), editedByName: r.editedByName ?? 'You' };
      save(list.map((x) => (x.id === r.id ? edited : x)));
    },
    async remove(id) {
      save(load().filter((x) => x.id !== id));
    },
  };
}

// ───────────────────────── Waiting on the phone ─────────────────────────

/** A finished interview not yet on the server. */
export interface PdmPending {
  response: PdmResponse;
  /** Only sent while this person is signed in (the server checks it's theirs). */
  userId: string | null;
  /** The server refused it (not a connection problem): shown, so it can be looked at. */
  error?: string;
  /** Corrected answers to an interview already on the server (otherwise a new interview). */
  edit?: boolean;
  /** Changes each time it's saved: a send only clears the version it sent. */
  rev?: string;
}

export interface PdmOutbox {
  pending(): PdmPending[];
  /**
   * Keep it on the phone first, then try to send it. `edit`: corrections to one already sent. A
   * change to one still waiting here replaces it, so only the latest goes.
   */
  submit(r: PdmResponse, opts?: { edit?: boolean }): Promise<void>;
  /** Send what's waiting (for the signed-in person). */
  sync(): Promise<void>;
  discard(id: string): Promise<void>;
  /** Clear a refusal and send it again (e.g. after the person's access was fixed). */
  retry(id: string): Promise<void>;
  subscribe(fn: (event: { type: 'pending' } | { type: 'synced'; count: number }) => void): () => void;
  ready: Promise<void>;
}

const OUTBOX_KEY = 'pdm:outbox:v1';
const LOCAL_OUTBOX = 'philrads.pdm.outbox.v1';
let revCount = 0;
const newRev = () => `${Date.now().toString(36)}.${(revCount++).toString(36)}.${Math.random().toString(36).slice(2, 8)}`;

/**
 * Finished interviews wait on the phone (IndexedDB, or localStorage when that isn't available) until
 * they reach the server. Sent when the connection comes back, when the app opens and on demand.
 *
 * Never two of one interview: its id is made on the phone, the server stores an id once, and here
 * one id is one entry (a later save replaces it). Every change re-reads what's kept first, so a
 * second tab of the portal can't overwrite it, and a send only clears the version it sent: answers
 * changed during a send go next, as corrections.
 */
export function createPdmOutbox(
  inner: PdmService,
  currentUser: () => Promise<string | null>,
  opts: { key?: string; localKey?: string; autoSync?: boolean } = {},
): PdmOutbox {
  const key = opts.key ?? OUTBOX_KEY;
  const localKey = opts.localKey ?? LOCAL_OUTBOX;
  let items: PdmPending[] = [];
  const listeners = new Set<(e: { type: 'pending' } | { type: 'synced'; count: number }) => void>();
  const emit = (e: { type: 'pending' } | { type: 'synced'; count: number }) => listeners.forEach((fn) => fn(e));

  /** What's kept on the phone now (another tab may have changed it). */
  const load = async (): Promise<PdmPending[]> => {
    let saved: PdmPending[] = [];
    try {
      saved = (await idbGet<PdmPending[]>('kv', key)) ?? [];
    } catch {
      /* no IndexedDB */
    }
    try {
      const local = JSON.parse(localStorage.getItem(localKey) ?? '[]') as PdmPending[];
      for (const p of local) if (!saved.some((s) => s.response.id === p.response.id)) saved.push(p);
    } catch {
      /* nothing kept there */
    }
    // One entry per interview, each with a version.
    const out: PdmPending[] = [];
    for (const p of saved) {
      const item = p.rev ? p : { ...p, rev: `old.${p.response.id}` };
      const at = out.findIndex((x) => x.response.id === item.response.id);
      if (at >= 0) out[at] = item;
      else out.push(item);
    }
    return out;
  };

  const persist = async (list: PdmPending[]) => {
    try {
      await idbPut('kv', list, key);
      localStorage.removeItem(localKey);
    } catch {
      try {
        localStorage.setItem(localKey, JSON.stringify(list));
      } catch {
        throw new Error('This phone has no room to keep the interview. Free up some space and try again.');
      }
    }
  };

  // Changes go one at a time, each on a fresh read.
  let chain: Promise<unknown> = Promise.resolve();
  const mutate = (fn: (list: PdmPending[]) => PdmPending[]): Promise<void> => {
    const run = chain.then(async () => {
      const next = fn(await load());
      await persist(next);
      items = next;
      emit({ type: 'pending' });
    });
    chain = run.catch(() => undefined);
    return run;
  };

  const ready = (async () => {
    items = await load();
    if (items.length) emit({ type: 'pending' });
  })();

  let syncing: Promise<void> | null = null;
  /** Something changed during a send: go round once more when it's done. */
  let again = false;
  const sync = (): Promise<void> => {
    if (syncing) {
      again = true;
      return syncing;
    }
    syncing = (async () => {
      await ready;
      await chain;
      const me = await currentUser().catch(() => null);
      let sent = 0;
      for (const p of await load()) {
        if (p.error || (p.userId && p.userId !== me)) continue;
        try {
          await (p.edit ? inner.update(p.response) : inner.submit(p.response));
          sent++;
          // Done, unless it was changed while sending: then the change goes next, as a correction.
          await mutate((list) => list.flatMap((x) => (x.response.id !== p.response.id ? [x] : x.rev === p.rev ? [] : [{ ...x, edit: true }]))).catch(() => undefined);
        } catch (e) {
          if (e instanceof PdmOfflineError) break;
          const error = e instanceof Error ? e.message : 'The server refused it.';
          await mutate((list) => list.map((x) => (x.rev === p.rev ? { ...x, error } : x))).catch(() => undefined);
        }
      }
      if (sent) emit({ type: 'synced', count: sent });
    })().finally(() => {
      syncing = null;
      if (again) {
        again = false;
        void sync();
      }
    });
    return syncing;
  };

  if (typeof window !== 'undefined' && opts.autoSync !== false) {
    window.addEventListener('online', () => void sync());
    void ready.then(() => (navigator.onLine && items.length ? sync() : undefined));
  }

  return {
    pending: () => items,
    ready,
    async submit(r, o) {
      await ready;
      const userId = await currentUser().catch(() => null);
      await mutate((list) => {
        const waiting = list.find((x) => x.response.id === r.id);
        // Still waiting: send the latest answers instead (a new one stays new).
        if (waiting) return list.map((x) => (x === waiting ? { response: r, userId: x.userId ?? userId, rev: newRev(), ...(x.edit ? { edit: true } : {}) } : x));
        return [...list, { response: r, userId, rev: newRev(), ...(o?.edit ? { edit: true } : {}) }];
      });
      void sync();
    },
    sync,
    async discard(id) {
      await ready;
      await mutate((list) => list.filter((x) => x.response.id !== id)).catch(() => undefined);
    },
    async retry(id) {
      await ready;
      await mutate((list) => list.map((x) => (x.response.id === id ? { response: x.response, userId: x.userId, rev: newRev(), ...(x.edit ? { edit: true } : {}) } : x))).catch(() => undefined);
      await sync();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
