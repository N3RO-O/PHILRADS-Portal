import { Pencil } from 'lucide-react';
import { answerText, questionTitle, type Visible } from '../../pdm/logic';
import type { Answers } from '../../pdm/types';

/**
 * Every question asked and its answer, a section at a time: the review before sending and the
 * saved interview. With `onChange`, each section has a button back to its questions.
 */
export function AnswerSheet({ steps, answers, onChange, flagMissing }: { steps: Visible[]; answers: Answers; onChange?: (step: number) => void; flagMissing?: boolean }) {
  return (
    <>
      {steps.map(({ section, questions }, i) => (
        <section key={section.id} className="card flex flex-col gap-3" aria-label={section.title}>
          <div className="flex items-start gap-2">
            <h3 className="min-w-0 flex-1 font-semibold text-ink">{section.title}</h3>
            {onChange && (
              <button type="button" className="chip shrink-0" onClick={() => onChange(i)} aria-label={`Change answers in ${section.title}`}>
                <Pencil className="h-3.5 w-3.5" aria-hidden /> Change
              </button>
            )}
          </div>
          <dl className="flex flex-col gap-3">
            {questions.map((q) => {
              const text = answerText(q, answers);
              return (
                <div key={q.id} className="flex flex-col gap-0.5">
                  <dt className="text-xs text-ink-soft">{questionTitle(q)}</dt>
                  <dd className="text-sm text-ink">
                    {text || <span className={flagMissing ? 'font-semibold text-status-low' : 'text-muted'}>No answer</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </>
  );
}

/** How many questions asked have no answer. */
export const missingCount = (steps: Visible[], answers: Answers) => steps.reduce((n, s) => n + s.questions.filter((q) => !answerText(q, answers)).length, 0);
