import { createPublicationPreview } from './quiz-publication-preview';
import { generatedQuizSchema, type IGeneratedQuiz, type IQuizQuestion } from './quiz-contract';

/** Produce playable content from the same fields reviewed in the publication preview. */
export function publicPlayQuiz(quiz: IGeneratedQuiz): IGeneratedQuiz {
  const preview = createPublicationPreview(quiz);
  const questions = quiz.questions.map((original, index): IQuizQuestion => {
    const item = preview.questions[index];
    const groups = item.groups.map((group, groupIndex) => ({
      id: `group-${groupIndex + 1}`, label: group.label,
      choices: group.choices.map((choice, choiceIndex) => ({
        id: `g${groupIndex + 1}-c${choiceIndex + 1}`, text: choice.text,
      })),
    }));
    const correctChoiceIds = groups.flatMap((group, groupIndex) => group.choices
      .filter((_, choiceIndex) => item.groups[groupIndex].choices[choiceIndex].isCorrect)
      .map(choice => choice.id));
    const details = {
      id: `question-${index + 1}`, prompt: item.prompt, originalPrompt: null,
      topic: preview.topic, skill: '', choices: [], correctChoiceIds,
      rubric: original.rubric.map((criterion, index) => ({
        criterion: item.rubric[index], weight: criterion.weight,
      })),
      rationale: item.rationale, tip: item.tip, citations: [],
      caseStudy: original.caseStudy && item.caseChart ? {
        id: `case-${quiz.questions.findIndex(question =>
          question.caseStudy?.id === original.caseStudy?.id)}`,
        position: original.caseStudy.position, ...item.caseChart,
        feedbackVersion: original.caseStudy.feedbackVersion,
        diagnosisKind: original.caseStudy.diagnosisKind,
      } : undefined,
    };
    if (original.format === 'medication') {
      if (!item.medicationName) throw new Error('Missing reviewed medication.');
      return { ...details, format: 'medication', medication: { name: item.medicationName,
        category: groups[0], treatment: groups[1] } };
    }
    if (original.format === 'cloze') return { ...details, format: 'cloze', blanks: groups };
    if (original.format === 'bow_tie') {
      if (!item.bowTie) throw new Error('Missing reviewed patient chart.');
      return { ...details, format: 'bow_tie', bowTie: {
        assessment: item.bowTie.assessment, notes: item.bowTie.notes,
        condition: groups[0], interventions: groups[1], evaluations: groups[2],
      } };
    }
    return { ...details,
      format: original.format === 'short_response' ? 'short_response' : original.format,
      choices: groups[0]?.choices ?? [],
    };
  });
  return generatedQuizSchema.parse({
    title: preview.title, model: 'published', formatVersion: quiz.formatVersion,
    questions, objectives: [], sourceIssues: [], supplemental: [],
  });
}
