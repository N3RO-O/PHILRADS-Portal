/**
 * Post-distribution monitoring (PDM) forms, written as data: each question, its choices, when it is
 * shown and which answers end the interview. The interview screen, the summary and the Excel file
 * are all built from these, so a form change is made here once.
 */

/** An answer: one choice, several choices, typed text, or one choice per row of a table. */
export type Answer = string | string[] | Record<string, string>;
export type Answers = Record<string, Answer>;

export interface Choice {
  value: string;
  label: string;
  /** The Filipino wording, shown under the English. */
  tl?: string;
  /** "Others / Iba pa": asks for the answer in a text box (kept as `<question>__other`). */
  other?: boolean;
  /** "None": in a select-all question, clears the other ticks (and is cleared by them). */
  none?: boolean;
  /** Picking it ends the interview after this question (and its follow-ups marked `afterEnd`). */
  ends?: boolean;
}

interface Base {
  id: string;
  /** The number printed on the paper form ("12"), if it has one. */
  no?: string;
  label: string;
  tl?: string;
  /** Shown only when this is true for the answers so far. */
  showIf?: (a: Answers) => boolean;
  /** Still asked after an answer that ends the interview (e.g. the reason for saying no). */
  afterEnd?: boolean;
  /** A short line under the question for the enumerator. */
  hint?: string;
}

export type Question =
  | (Base & { kind: 'single'; choices: Choice[] })
  | (Base & { kind: 'multi'; choices: Choice[] })
  | (Base & { kind: 'text'; long?: boolean; placeholder?: string })
  | (Base & { kind: 'grid'; rows: { id: string; label: string }[]; cols: Choice[] })
  /**
   * A barangay picked from the PSGC list (province, city or municipality, barangay), or typed when
   * it isn't there. Kept as words ("Sua, Malinao, Albay"); the pick is kept under `<id>__pick`
   * and, with `street`, an optional purok, zone or street under `<id>__street`.
   */
  | (Base & { kind: 'place'; street?: boolean });

export interface Section {
  id: string;
  title: string;
  /** A word or two for the summary's section tabs. */
  short?: string;
  /** Read aloud or shown before the questions (the consent statement). */
  intro?: string[];
  questions: Question[];
}

export type PdmFormId = 'assistance' | 'shelter';

export interface PdmForm {
  id: PdmFormId;
  /** Bumped when questions change, so old interviews are still read correctly. */
  version: number;
  title: string;
  /** For lists and the Excel file name. */
  short: string;
  summary: string;
  /** The question whose answer names the place (barangay), for lists and filters. */
  placeQuestion: string;
  sections: Section[];
  /** Read at the end. */
  thanks: string;
}
