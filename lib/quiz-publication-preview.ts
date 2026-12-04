import { parseClozePrompt } from './cloze-prompt';
import { isGroupedQuestion, responseGroups, type IGeneratedQuiz,
  type IQuizQuestion } from './quiz-contract';

const webLink = /\b(?:(?:https?|ftp):\/\/|www\.)[^\s<>()\[\]{}]+/gi;

function shareableText(value: string | undefined) {
  return value?.replace(webLink, '[link removed]') ?? '';
}

function previewQuestion(question: IQuizQuestion) {
  const correct = new Set(question.correctChoiceIds);
  const isGrouped = isGroupedQuestion(question);
  const groups = isGrouped ? responseGroups(question)
    : question.choices.length ? [{ label: 'Answer choices', choices: question.choices }] : [];
  const caseChart = question.caseStudy;
  const bowTie = question.format === 'bow_tie' ? question.bowTie : null;
  const prompt = question.format === 'cloze'
    ? parseClozePrompt(question.prompt, question.blanks).parts.map(part =>
      part.type === 'text' ? part.text : `[Blank ${part.index + 1}]`).join('')
    : question.prompt;
  return {
    prompt: shareableText(prompt),
    medicationName: question.format === 'medication'
      ? shareableText(question.medication.name) : undefined,
    caseChart: caseChart ? {
      title: shareableText(caseChart.title),
      assessment: shareableText(caseChart.assessment),
      notes: shareableText(caseChart.notes),
      update: shareableText(caseChart.update),
    } : null,
    bowTie: bowTie ? {
      title: '',
      update: '',
      assessment: shareableText(bowTie.assessment),
      notes: shareableText(bowTie.notes),
    } : null,
    groups: groups.map((group, index) => ({
      label: question.format === 'cloze' ? `Blank ${index + 1}` : shareableText(group.label),
      choices: group.choices.map(choice => ({
        text: shareableText(choice.text),
        isCorrect: correct.has(choice.id),
      })),
    })),
    rubric: question.rubric.map(item => shareableText(item.criterion)),
    rationale: shareableText(question.rationale),
    tip: shareableText(question.tip),
  };
}

/** Copy only the content shown to an owner reviewing a quiz for publication. */
export function createPublicationPreview(quiz: IGeneratedQuiz) {
  return {
    title: shareableText(quiz.title),
    description: shareableText(quiz.description),
    topic: shareableText(quiz.topic),
    tags: quiz.tags?.map(shareableText) ?? [],
    questions: quiz.questions.map(previewQuestion),
  };
}
