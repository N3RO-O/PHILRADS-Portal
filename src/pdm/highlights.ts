import type { PdmFormId } from './types';

export interface Highlight {
  /** The question. */
  id: string;
  /** A short title for its tile. */
  title: string;
}

/**
 * The questions shown as tiles in the results overview and at the top of the report: who was
 * interviewed, and the answers that say most about how the help went. The rest of the form is a
 * press away.
 */
export const HIGHLIGHTS: Record<PdmFormId, { who: Highlight[]; said: Highlight[] }> = {
  assistance: {
    who: [
      { id: 'd2', title: 'Sex' },
      { id: 'd4', title: 'Age' },
      { id: 'd7', title: 'Household size' },
      { id: 'd8', title: 'Vulnerable groups at home' },
    ],
    said: [
      { id: 'q11', title: 'Found the help useful' },
      { id: 'q4', title: 'Met their immediate needs' },
      { id: 'q12', title: 'Treated with respect' },
      { id: 'q21', title: 'Know how to give feedback' },
    ],
  },
  shelter: {
    who: [
      { id: 'sex', title: 'Sex' },
      { id: 'registered', title: 'Registered beneficiary' },
      { id: 'household', title: 'Household size' },
      { id: 'groups', title: 'Vulnerable groups at home' },
    ],
    said: [
      { id: 's25', title: 'Satisfaction with the kit' },
      { id: 's12', title: 'Applied the techniques' },
      { id: 's22', title: 'Kit makes the house safer' },
      { id: 's19', title: 'Confident applying them' },
    ],
  },
};
