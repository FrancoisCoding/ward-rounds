import type { IQuizQuestion } from '../../lib/quiz-contract';

/** Source-bound paired item shared by medication acceptance checks. */
export function medicationQuestion(): Extract<IQuizQuestion, { format: 'medication' }> {
  return {
    id: 'medication-1',
    format: 'medication',
    topic: 'Medication concepts',
    skill: 'Connect category and use',
    prompt: 'Identify the category and treatment use supported by the lecture.',
    originalPrompt: null,
    choices: [],
    rubric: [],
    correctChoiceIds: ['category-a', 'treatment-a'],
    medication: {
      name: 'Course medication A',
      category: {
        id: 'category',
        label: 'Medication category',
        choices: [
          { id: 'category-a', text: 'Category alpha' },
          { id: 'category-b', text: 'Category beta' },
        ],
      },
      treatment: {
        id: 'treatment',
        label: 'What it treats',
        choices: [
          { id: 'treatment-a', text: 'Condition alpha' },
          { id: 'treatment-b', text: 'Condition beta' },
        ],
      },
    },
    rationale:
      'The lecture places Course medication A in Category alpha and lists Condition alpha as its use.',
    tip: 'Connect each medication to the category and use stated in your material.',
    citations: [
      {
        sourceId: '20000000-0000-4000-8000-000000000003',
        sourceTitle: 'Course lecture',
        position: 1,
        label: 'Notes',
        evidenceType: 'quote',
        evidence: 'Course medication A belongs to Category alpha and treats Condition alpha.',
      },
    ],
  };
}
