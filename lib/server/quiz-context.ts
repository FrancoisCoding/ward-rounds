import { inspectSourceText } from '../source-text';
import { MAX_QUIZ_QUESTIONS } from '../quiz-contract';
import type { IGenerationSource } from './quiz-generation';

const SECTIONS_PER_BATCH = 20;
const CHARACTERS_PER_BATCH = 24_000;
const MAX_BATCHES = 8;

/** Prepare new generation context while retaining source identity and section positions. */
export function prepareGenerationSources(sources: IGenerationSource[]): IGenerationSource[] {
  return sources.map(source => ({ ...source, sections: source.sections.map(section => {
    if (!section.body) return section;
    const inspected = inspectSourceText(section.body);
    const isUnreadable = section.status === 'unreadable' || inspected.quality === 'unreadable';
    return { ...section, body: isUnreadable ? null : inspected.text,
      status: isUnreadable ? 'unreadable' : section.status };
  }) }));
}

export function batchQuizSources(sources: IGenerationSource[]) {
  const sections = sources.flatMap(source => source.sections.flatMap(section =>
    section.body?.trim() ? [{ source, section, weight: section.body.length + 600 }] : [],
  ));
  if (!sections.length) return [];

  let remainingWeight = sections.reduce((total, item) => total + item.weight, 0);
  const batchCount = Math.min(MAX_BATCHES, sections.length, Math.max(
    Math.ceil(sections.length / SECTIONS_PER_BATCH),
    Math.ceil(remainingWeight / CHARACTERS_PER_BATCH),
  ));
  const batches: IGenerationSource[][] = [];
  let offset = 0;
  for (let remaining = batchCount; remaining > 0; remaining -= 1) {
    const budget = remainingWeight / remaining;
    const lastOffset = sections.length - remaining;
    const grouped = new Map<string, IGenerationSource>();
    let weight = 0;
    do {
      const { source, section, weight: sectionWeight } = sections[offset++];
      let batchSource = grouped.get(source.id);
      if (!batchSource) {
        batchSource = { id: source.id, title: source.title, sections: [] };
        grouped.set(source.id, batchSource);
      }
      batchSource.sections.push(section);
      weight += sectionWeight;
    } while (offset <= lastOffset && (remaining === 1
      || weight + sections[offset].weight / 2 <= budget));
    remainingWeight -= weight;
    batches.push([...grouped.values()]);
  }
  return batches;
}

export function quizQuestionTargets(batches: IGenerationSource[][], maximum = MAX_QUIZ_QUESTIONS) {
  const counts = batches.map(batch => batch.reduce((count, source) =>
    count + source.sections.length, 0));
  const sections = counts.reduce((total, count) => total + count, 0);
  const goal = Math.min(maximum, Math.max(12, Math.ceil(sections / 2)));
  const additional = goal - batches.length;
  let seen = 0;
  let allocated = 0;
  const perBatch = counts.map(count => {
    seen += count;
    const total = Math.floor(seen * additional / sections);
    const target = 1 + total - allocated;
    allocated = total;
    return target;
  });
  return { goal, perBatch };
}
