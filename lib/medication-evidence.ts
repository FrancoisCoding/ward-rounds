import { responseGroups, type IQuizQuestion } from './quiz-contract';

function normalized(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function containsTerm(evidence: string, term: string) {
  const escaped = normalized(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(?:^|[^\\p{L}\\p{N}])' + escaped + '(?=$|[^\\p{L}\\p{N}])', 'u').test(
    normalized(evidence),
  );
}

/** Require an explicit quoted medication name and keyed fact for both paired groups. */
export function hasMedicationEvidence(question: IQuizQuestion, sourcePassages: string[] = []) {
  if (question.format !== 'medication') return true;
  return responseGroups(question).every((group) => {
    const answer = group.choices.find((choice) => question.correctChoiceIds.includes(choice.id));
    const alternatives = group.choices.filter(
      (choice) => !question.correctChoiceIds.includes(choice.id),
    );
    const contexts = [
      ...question.citations.map((citation) => citation.evidence),
      ...sourcePassages,
    ].flatMap((passage) => passage.split(/(?<=[.!?])\s+|\n+/));
    if (
      contexts.some(
        (context) =>
          containsTerm(context, question.medication.name) &&
          alternatives.some((choice) => containsTerm(context, choice.text)),
      )
    )
      return false;
    return Boolean(
      answer &&
      question.citations.some(
        (citation) =>
          citation.evidenceType !== 'visual' &&
          containsTerm(citation.evidence, question.medication.name) &&
          containsTerm(citation.evidence, answer.text),
      ),
    );
  });
}
