import { z } from 'zod';
import { isGroupedQuestion, quizQuestionSchema, responseGroups, validAnswerKey,
  type IQuizQuestion } from './quiz-contract';
import { quizRevisionSchema } from './quiz-detail';

export const QUESTION_TEXT_LIMIT = 2400;
const paragraph = z.string().trim().min(1).max(QUESTION_TEXT_LIMIT);
const identifier = z.string().min(1).max(240);
const choice = z.object({ id: identifier, text: paragraph }).strict();
const criterion = z.object({
  criterion: paragraph, weight: z.number().positive().max(100),
}).strict();
const chart = z.object({ assessment: paragraph, notes: paragraph }).strict();

export const questionEditSchema = z.object({
  prompt: paragraph,
  rationale: paragraph,
  tip: paragraph,
  choices: z.array(choice).max(35),
  correctChoiceIds: z.array(identifier).max(35),
  rubric: z.array(criterion).max(12),
  chart: chart.optional(),
  medicationName: z.string().trim().min(1).max(180).optional(),
}).strict();
export type TQuestionEdit = z.infer<typeof questionEditSchema>;

export const saveQuizQuestionSchema = quizRevisionSchema.extend({
  question: questionEditSchema,
}).strict();
export const savedQuizQuestionSchema = quizRevisionSchema.extend({ question: quizQuestionSchema });

/** List editable choices in saved group order. */
export function questionChoices(question: IQuizQuestion) {
  return isGroupedQuestion(question)
    ? responseGroups(question).flatMap(group => group.choices)
    : question.choices;
}

/** Extract the fields owners can revise without replacing question identities or evidence. */
export function questionEditFields(question: IQuizQuestion): TQuestionEdit {
  return {
    prompt: question.prompt,
    rationale: question.rationale,
    tip: question.tip,
    choices: questionChoices(question),
    correctChoiceIds: question.correctChoiceIds,
    rubric: question.rubric,
    medicationName: question.format === 'medication' ? question.medication.name : undefined,
    chart: question.format === 'bow_tie'
      ? { assessment: question.bowTie.assessment, notes: question.bowTie.notes }
      : undefined,
  };
}

/** Apply validated edits while preserving the question's saved format and structure. */
export function applyQuestionEdit(original: IQuizQuestion, fields: TQuestionEdit) {
  const originals = questionChoices(original);
  if (originals.length !== fields.choices.length
    || originals.some((item, index) => item.id !== fields.choices[index]?.id)
    || fields.rubric.length !== original.rubric.length
    || (original.format === 'bow_tie') !== Boolean(fields.chart)
    || (original.format === 'medication') !== Boolean(fields.medicationName)) return null;

  const choices = new Map(fields.choices.map(item => [item.id, item.text]));
  function updateChoices<T extends { choices: IQuizQuestion['choices'] }>(group: T): T {
    return { ...group, choices: group.choices.map(item => ({
      ...item, text: choices.get(item.id) ?? item.text,
    })) };
  }
  const keys = new Set(fields.correctChoiceIds);
  if (keys.size !== fields.correctChoiceIds.length
    || fields.correctChoiceIds.some(id => !choices.has(id))) return null;
  const updated = {
    ...original,
    prompt: fields.prompt,
    rationale: fields.rationale,
    tip: fields.tip,
    rubric: fields.rubric,
    correctChoiceIds: originals.filter(item => keys.has(item.id)).map(item => item.id),
  };
  if (updated.format === 'short_response') {
    return keys.size === 0 && originals.length === 0 ? updated : null;
  }
  if (updated.format === 'medication' && fields.medicationName) {
    updated.medication = { name: fields.medicationName,
      category: updateChoices(updated.medication.category),
      treatment: updateChoices(updated.medication.treatment) };
  } else if (updated.format === 'cloze') {
    updated.blanks = updated.blanks.map(updateChoices);
  } else if (updated.format === 'bow_tie') {
    const { condition, interventions, evaluations } = updated.bowTie;
    updated.bowTie = { ...updated.bowTie, ...fields.chart,
      condition: updateChoices(condition), interventions: updateChoices(interventions),
      evaluations: updateChoices(evaluations) };
  } else {
    updated.choices = updateChoices(updated).choices;
  }
  return validAnswerKey(updated) ? updated : null;
}


/** Take the latest saved values for fields the owner has left untouched. */
export function reconcileQuestionDraft(
  base: TQuestionEdit, draft: TQuestionEdit, latest: TQuestionEdit,
): TQuestionEdit {
  function retainEdit<T>(original: T, edited: T, saved: T): T {
    return JSON.stringify(original) === JSON.stringify(edited) ? saved : edited;
  }
  return {
    prompt: retainEdit(base.prompt, draft.prompt, latest.prompt),
    rationale: retainEdit(base.rationale, draft.rationale, latest.rationale),
    tip: retainEdit(base.tip, draft.tip, latest.tip),
    choices: draft.choices.map((choice, index) =>
      retainEdit(base.choices[index], choice, latest.choices[index]) ?? choice),
    correctChoiceIds: retainEdit(
      base.correctChoiceIds, draft.correctChoiceIds, latest.correctChoiceIds,
    ),
    rubric: draft.rubric.map((item, index) =>
      retainEdit(base.rubric[index], item, latest.rubric[index]) ?? item),
    medicationName: retainEdit(base.medicationName, draft.medicationName, latest.medicationName),
    chart: base.chart && draft.chart && latest.chart ? {
      assessment: retainEdit(
        base.chart.assessment, draft.chart.assessment, latest.chart.assessment,
      ),
      notes: retainEdit(base.chart.notes, draft.chart.notes, latest.chart.notes),
    } : draft.chart,
  };
}
