interface ISampleQuestion {
  type: 'single' | 'multiple' | 'short';
  prompt: string;
  options: { id: string; label: string; isCorrect: boolean }[];
  rationale: string;
  tip: string;
  source: string;
}

export const sampleQuestions: ISampleQuestion[] = [
  {
    type: 'single',
    prompt: 'A patient reports new shortness of breath. Which assessment comes first?',
    options: [
      { id: 'breathing', label: 'Assess breathing and oxygen saturation.', isCorrect: true },
      { id: 'document', label: 'Document the report before assessing.', isCorrect: false },
      { id: 'diet', label: 'Ask what the patient ate for breakfast.', isCorrect: false },
      { id: 'teach', label: 'Review discharge teaching with the patient.', isCorrect: false },
    ],
    rationale: 'New breathing difficulty calls for a prompt assessment of respiratory status.',
    tip: 'Identify the immediate physiologic concern before considering routine care.',
    source: 'Sample lesson · Priority assessment',
  },
  {
    type: 'multiple',
    prompt: 'Which changes warrant prompt assessment? Select all that apply.',
    options: [
      { id: 'confusion', label: 'New confusion', isCorrect: true },
      { id: 'breathing', label: 'Sudden difficulty breathing', isCorrect: true },
      { id: 'blanket', label: 'A request for another blanket', isCorrect: false },
      { id: 'meal', label: 'A question about the lunch menu', isCorrect: false },
    ],
    rationale: 'New confusion and sudden breathing difficulty can indicate acute deterioration.',
    tip: 'Evaluate each choice on its own and pay attention to changes from baseline.',
    source: 'Sample lesson · Recognizing cues',
  },
  {
    type: 'short',
    prompt: 'Name one immediate assessment for a patient with new breathing difficulty.',
    options: [],
    rationale: 'Start by assessing respiratory status, such as breathing effort or oxygenation.',
    tip: 'Name a specific assessment that addresses the most urgent cue.',
    source: 'Sample lesson · Priority assessment',
  },
];

export function matchesSampleResponse(response: string) {
  const normalized = response.toLowerCase().trim().replace(/[.!]$/, '')
    .replace(/\s+/g, ' ').replace(/’/g, "'");
  const assessment = normalized.replace(/^i would /, '')
    .replace(/^(assess|check|evaluate|measure|observe|count) /, '')
    .replace(/^(the patient's(?: current)?|the|their) /, '')
    .replace(/ first$/, '');
  return [
    'breathing', 'breathing effort', 'work of breathing', 'respirations', 'respiratory status',
    'respiratory rate', 'oxygen saturation', 'oxygen levels', 'spo2', 'breaths per minute',
  ].includes(assessment);
}
