import type { IQuizQuestion } from '@/lib/quiz-contract';

function group(id: string, label: string, ...choices: string[]) {
  return { id, label, choices: choices.map((text, index) => ({ id: id + '-' + index, text })) };
}

const chart = {
  id: 'first-shift', title: 'Patient chart · First shift',
  assessment: 'The patient reported a sudden change in breathing after walking to the bathroom.',
  notes: 'The patient is resting in bed and says the breathing difficulty is new.',
};
const detail = {
  originalPrompt: null, topic: 'Priority assessment', skill: 'Recognize cues',
  rubric: [], choices: [],
};
function citation(label: string, evidence: string) {
  return [{ sourceId: 'sample', sourceTitle: 'Sample lesson', label, evidence, position: 1 }];
}

export const sampleQuestions: IQuizQuestion[] = [
  {
    ...detail, id: 'one', format: 'multiple_choice',
    prompt: 'A patient reports new shortness of breath. Which assessment comes first?',
    choices: group('assessment', '', 'Assess breathing and oxygen saturation.',
      'Document the report before assessing.', 'Ask what the patient ate for breakfast.',
      'Review discharge teaching with the patient.').choices,
    correctChoiceIds: ['assessment-0'],
    rationale: 'New breathing difficulty calls for a prompt assessment of respiratory status.',
    tip: 'Identify the immediate physiologic concern before routine care.',
    citations: citation('Priority assessment', 'Assess a new breathing concern promptly.'),
  },
  {
    ...detail, id: 'two', format: 'select_all',
    prompt: 'Which changes warrant prompt assessment?',
    choices: group('cues', '', 'New confusion', 'Sudden difficulty breathing',
      'A request for another blanket', 'A question about the lunch menu').choices,
    correctChoiceIds: ['cues-0', 'cues-1'],
    rationale: 'New confusion and sudden breathing difficulty can indicate acute deterioration.',
    tip: 'Evaluate each choice on its own and look for a change from baseline.',
    citations: citation('Recognizing cues', 'Prioritize new findings over routine requests.'),
  },
  {
    ...detail, id: 'three', format: 'cloze', caseStudy: { ...chart, position: 1 },
    prompt: 'Complete the assessment plan. Check [assessment] and compare it with [reference].',
    blanks: [group('assessment', 'Assessment', 'Oxygen saturation', 'Meal preferences'),
      group('reference', 'Reference', 'Baseline findings', 'Room assignment')],
    correctChoiceIds: ['assessment-0', 'reference-0'],
    rationale: 'Oxygenation and changes from baseline help guide the immediate assessment.',
    tip: 'Use relevant comparison data to recognize a change.',
    citations: citation('Assessment plan', 'Compare the current respiratory findings to baseline.'),
  },
  {
    ...detail, id: 'four', format: 'bow_tie',
    caseStudy: { ...chart, position: 2, update: 'The patient is now speaking in shorter phrases.' },
    prompt: 'Identify the priority concern, choose two interventions, and select two evaluations.',
    bowTie: {
      assessment: 'The patient is breathless at rest and speaks in short phrases.',
      notes: 'The change started suddenly and has progressed while the patient was resting.',
      condition: group('condition', 'Likely concern', 'Acute breathing difficulty', 'Routine fatigue'),
      interventions: group('intervention', 'Interventions', 'Stay with the patient',
        'Escalate the change promptly', 'Start routine discharge teaching'),
      evaluations: group('evaluation', 'Evaluations', 'Breathing effort',
        'Oxygen saturation trend', 'Interest in the next meal'),
    },
    correctChoiceIds: ['condition-0', 'intervention-0', 'intervention-1',
      'evaluation-0', 'evaluation-1'],
    rationale: 'A worsening breathing change takes priority. Reassess respiratory effort and '
      + 'oxygenation after escalating the change.',
    tip: 'Connect the concern directly to the action and its measurable outcome.',
    citations: citation('Recognizing deterioration', 'Follow changes in respiratory status.'),
  },
];
