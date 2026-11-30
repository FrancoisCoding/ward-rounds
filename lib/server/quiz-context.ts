import type { IGenerationSource } from './quiz-generation';

const SECTIONS_PER_BATCH = 40;
const CHARACTERS_PER_BATCH = 24_000;
const MAX_BATCHES = 8;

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
