import assert from 'node:assert/strict';
import { test } from 'node:test';
import { medicationQuestion } from '../support/medication-fixture';
import { canSubmitChoices, gradeWardAnswer } from '../../lib/solo-scoring';
import { hasMedicationEvidence } from '../../lib/medication-evidence';
import { generatedQuizSchema, validAnswerKey, type IGeneratedQuiz } from '../../lib/quiz-contract';
import { explainWardAnswer, presentWardQuestion } from '../../lib/ward-contract';
import {
  applyQuestionEdit,
  questionEditFields,
  reconcileQuestionDraft,
} from '../../lib/quiz-question-edit';
import { createPublicationPreview } from '../../lib/quiz-publication-preview';
import { publicPlayQuiz } from '../../lib/public-play-quiz';
import { generateActivityBatch } from '../../lib/server/activity-generation';
import { generateQuiz } from '../../lib/server/quiz-generation';

function quiz(): IGeneratedQuiz {
  return {
    title: 'Medication lecture',
    model: 'fixture',
    formatVersion: 2,
    questions: [medicationQuestion()],
    objectives: [],
    sourceIssues: [],
    supplemental: [],
  };
}

test('medication validates one choice per group and grades paired credit with the 60-second speed window', () => {
  const question = medicationQuestion();
  assert.ok(validAnswerKey(question));
  for (const ids of [
    [],
    ['category-a'],
    ['category-a', 'category-b'],
    ['category-a', 'treatment-a', 'treatment-b'],
    ['category-a', 'category-a'],
    ['category-a', 'foreign'],
  ]) {
    assert.equal(canSubmitChoices(question, ids), false);
    assert.equal(gradeWardAnswer(question, ids, 0, 2), null);
  }
  assert.deepEqual(gradeWardAnswer(question, question.correctChoiceIds, 0, 2), {
    accuracyPoints: 100,
    speedPoints: 100,
  });
  assert.deepEqual(gradeWardAnswer(question, question.correctChoiceIds, 30_000, 2), {
    accuracyPoints: 100,
    speedPoints: 50,
  });
  for (const elapsed of [60_000, 120_000, null]) {
    assert.deepEqual(gradeWardAnswer(question, question.correctChoiceIds, elapsed, 2), {
      accuracyPoints: 100,
      speedPoints: 0,
    });
  }
  for (const ids of [
    ['category-a', 'treatment-b'],
    ['category-b', 'treatment-a'],
  ]) {
    assert.deepEqual(gradeWardAnswer(question, ids, 0, 2), { accuracyPoints: 50, speedPoints: 0 });
    const breakdown = explainWardAnswer(question, { choiceIds: ids, score: 50 }, 2);
    assert.equal(breakdown?.type, 'groups');
    if (breakdown?.type === 'groups') {
      assert.deepEqual(
        breakdown.groups.map((group) => group.label),
        ['Medication category', 'What it treats'],
      );
      assert.equal(
        breakdown.groups.reduce((sum, group) => sum + group.earned, 0),
        1,
      );
    }
  }
  assert.deepEqual(gradeWardAnswer(question, ['category-b', 'treatment-b'], 0, 2), {
    accuracyPoints: 0,
    speedPoints: 0,
  });
  assert.equal(
    validAnswerKey({ ...question, correctChoiceIds: ['category-a', 'category-b'] }),
    false,
  );
  assert.equal(generatedQuizSchema.safeParse(quiz()).success, true);
});

test('medication preserves identities in play/editing and publishes only reviewed fields', () => {
  const question = medicationQuestion();
  const projected = presentWardQuestion(question, undefined, (choices) => [...choices].reverse());
  assert.equal(projected.format, 'medication');
  assert.doesNotMatch(JSON.stringify(projected), /correctChoiceIds|rationale|citations/);
  if (projected.format === 'medication') {
    assert.equal(projected.medication.category.choices[0].id, 'category-b');
  }
  const fields = questionEditFields(question);
  const edited = applyQuestionEdit(question, {
    ...fields,
    medicationName: 'Revised name',
    choices: fields.choices.map((choice) => ({ ...choice, text: 'Revised ' + choice.text })),
    correctChoiceIds: ['category-b', 'treatment-b'],
  });
  assert.equal(edited?.format, 'medication');
  if (edited?.format === 'medication') {
    assert.equal(edited.medication.name, 'Revised name');
    assert.equal(edited.medication.treatment.choices[0].id, 'treatment-a');
    assert.equal(edited.medication.treatment.choices[0].text, 'Revised Condition alpha');
  }
  assert.equal(applyQuestionEdit(question, { ...fields, medicationName: undefined }), null);
  const reconciled = reconcileQuestionDraft(
    fields,
    { ...fields, medicationName: 'My draft' },
    { ...fields, medicationName: 'New saved name', tip: 'New saved tip' },
  );
  assert.equal(reconciled.medicationName, 'My draft');
  assert.equal(reconciled.tip, 'New saved tip');
  const privateQuiz = quiz();
  privateQuiz.questions[0] = {
    ...question,
    medication: {
      ...question.medication,
      name: question.medication.name + ' https://private.example/source',
    },
  };
  const preview = createPublicationPreview(privateQuiz);
  assert.match(preview.questions[0].medicationName ?? '', /\[link removed\]/);
  const published = publicPlayQuiz(privateQuiz);
  const item = published.questions[0];
  assert.equal(item.format, 'medication');
  assert.deepEqual(item.citations, []);
  assert.doesNotMatch(JSON.stringify(published), /private.example|20000000-0000/);
  assert.deepEqual(gradeWardAnswer(item, ['g1-c1', 'g2-c1'], null, 2), {
    accuracyPoints: 100,
    speedPoints: 0,
  });
});

test('medication evidence requires the named medication and both keyed facts, not a mention or substring', () => {
  const question = medicationQuestion();
  assert.ok(hasMedicationEvidence(question));
  assert.equal(
    hasMedicationEvidence(question, ['Course medication A belongs to Category beta.']),
    false,
  );
  assert.equal(
    hasMedicationEvidence(question, ['Course medication A treats Condition beta.']),
    false,
  );
  assert.ok(
    hasMedicationEvidence({
      ...question,
      citations: [
        { ...question.citations[0], evidence: 'Course medication A belongs to Category alpha.' },
        {
          ...question.citations[0],
          sourceId: '20000000-0000-4000-8000-000000000004',
          evidence: 'Course medication A treats Condition alpha.',
        },
      ],
    }),
  );
  for (const evidence of [
    'Course medication A is mentioned.',
    'Course medication A belongs to Category alpha.',
    'Course medication A treats Condition alpha.',
    'Other medication belongs to Category alpha and treats Condition alpha.',
    'Course medication A belongs to Category alpha or Category beta and treats Condition alpha.',
    'Course medication AB belongs to Category alpha and treats Condition alpha.',
  ]) {
    assert.equal(
      hasMedicationEvidence({ ...question, citations: [{ ...question.citations[0], evidence }] }),
      false,
    );
  }
});

test('generation accepts supported paired facts at every difficulty and keeps useful questions when medication support is missing', async () => {
  const saved = medicationQuestion();
  const citation = saved.citations[0];
  const reference = {
    sourceId: citation.sourceId,
    position: 1,
    evidenceType: 'quote' as const,
    evidence: citation.evidence,
  };
  const source = {
    id: citation.sourceId,
    title: 'Course lecture',
    sections: [
      { position: 1, label: 'Notes', body: citation.evidence, status: 'ready' },
      {
        position: 2,
        label: 'Notes 2',
        body: 'Compare findings with the documented baseline.',
        status: 'ready',
      },
    ],
  };
  const common = {
    prompt: saved.prompt,
    originalPrompt: null,
    originalOrder: null,
    topic: saved.topic,
    skill: saved.skill,
    choices: [],
    correctChoices: [],
    rubric: [],
    rationale: saved.rationale,
    tip: saved.tip,
    citations: [reference],
  };
  const medication = {
    ...common,
    format: 'medication',
    medicationName: saved.medication.name,
    groups: [saved.medication.category, saved.medication.treatment].map((group) => ({
      label: group.label,
      choices: group.choices.map((choice) => choice.text),
      correctChoices: [1],
      evidence: reference,
    })),
  };
  const fallback = {
    ...common,
    format: 'multiple_choice',
    prompt: 'What should findings be compared with?',
    choices: ['Documented baseline', 'An unrelated schedule'],
    correctChoices: [1],
    citations: [{ ...reference, position: 2, evidence: source.sections[1].body }],
  };
  for (const difficulty of ['easy', 'medium', 'hard'] as const) {
    const result = await generateQuiz({
      sources: [source],
      difficulty,
      apiKey: 'fixture',
      model: 'fixture',
      fetcher: async (_url, init) => {
        assert.match(String(init?.body), /no medication quota/i);
        return Response.json({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: 'Course lecture',
                      cases: [],
                      questions: [
                        medication,
                        fallback,
                        {
                          ...medication,
                          prompt: 'Missing treatment evidence',
                          groups: [
                            medication.groups[0],
                            { ...medication.groups[1], evidence: null },
                          ],
                        },
                        {
                          ...medication,
                          prompt: 'Fabricated quote',
                          groups: medication.groups.map((group) => ({
                            ...group,
                            evidence: { ...reference, evidence: 'An invented quoted passage.' },
                          })),
                        },
                      ],
                      objectives: [],
                      sourceIssues: [],
                      supplemental: [],
                    }),
                  },
                ],
              },
            },
          ],
        });
      },
    });
    assert.equal(result.questions.filter((question) => question.format === 'medication').length, 1);
    assert.ok(result.questions.some((question) => question.format === 'multiple_choice'));
    assert.match(result.coverageNotes?.join(' ') ?? '', /could not be verified/);
  }
});

test('scenario generation accepts supported medication groups and withholds cases missing a keyed fact', async () => {
  const question = medicationQuestion();
  const source = {
    id: question.citations[0].sourceId,
    title: 'Course lecture',
    sections: [
      {
        position: 1,
        label: 'Notes',
        status: 'ready',
        body: question.citations[0].evidence,
      },
    ],
  };
  const scenario = {
    title: 'Fictional patient case',
    assessment: 'Source-based assessment.',
    notes: 'Fictional teaching case.',
    diagnosisKind: 'medical_condition',
    questions: [question, { ...question, id: 'medication-2' }, { ...question, id: 'medication-3' }],
  };
  for (const isSupported of [true, false]) {
    const result = await generateActivityBatch({
      kind: 'scenario',
      difficulty: 'medium',
      sources: [source],
      excluded: [],
      target: 1,
      apiKey: 'fixture',
      model: 'fixture',
      fetcher: async () =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: 'Lecture',
                      notes: [],
                      gaps: [],
                      cases: [
                        {
                          ...scenario,
                          questions: scenario.questions.map((item) =>
                            isSupported
                              ? item
                              : {
                                  ...item,
                                  medication: {
                                    ...item.medication,
                                    treatment: {
                                      ...item.medication.treatment,
                                      choices: item.medication.treatment.choices.map((choice) =>
                                        choice.id === 'treatment-a'
                                          ? { ...choice, text: 'Unsupported treatment' }
                                          : choice,
                                      ),
                                    },
                                  },
                                },
                          ),
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
    });
    assert.equal(result.payload.kind, 'scenario');
    if (result.payload.kind === 'scenario')
      assert.equal(result.payload.cases.length, Number(isSupported));
  }
});
