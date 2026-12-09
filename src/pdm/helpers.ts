import type { Answers, Choice } from './types';

/** A choice from the paper's "English / Filipino" wording. */
export function ch(value: string, text: string, extra: Partial<Choice> = {}): Choice {
  const [label, tl] = text.split(' / ').map((s) => s.trim());
  return { value, label, ...(tl && tl !== label ? { tl } : {}), ...extra };
}

export const YES = ch('yes', 'Yes / Oo');
export const NO = ch('no', 'No / Hindi');
export const NOT_SURE = ch('not_sure', 'Not sure / Hindi sigurado');
export const PREFER_NOT = ch('prefer_not', 'Prefer not to answer / Ayaw sagutin');
export const PARTIALLY = ch('partially', 'Partially / Bahagya lamang');
export const OTHER = (text = 'Others / Iba pa') => ch('other', text, { other: true });

/** Whether `id` was answered with `value` (or one of `values`). */
export const is =
  (id: string, ...values: string[]) =>
  (a: Answers) => {
    const v = a[id];
    return typeof v === 'string' ? values.includes(v) : Array.isArray(v) ? v.some((x) => values.includes(x)) : false;
  };
