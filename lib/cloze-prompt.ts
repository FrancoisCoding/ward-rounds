import type { TAttemptQuestion } from './ward-contract';

type TClozeBlank = Extract<TAttemptQuestion, { format: 'cloze' }>['blanks'][number];
type TClozePart = { type: 'text'; text: string } | { type: 'blank'; index: number };

const marker = /\{\{\s*([^{}\n]{1,100})\s*\}\}|\[\s*([^\[\]\n]{1,100})\s*\]|_{2,}/g;
const normalize = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Resolve saved marker styles to blank IDs without treating clinical brackets as blanks. */
export function parseClozePrompt(prompt: string, blanks: readonly TClozeBlank[]) {
  const matches = [...prompt.matchAll(marker)].map(match => {
    const token = match[1] ?? match[2] ?? match[0];
    const normalized = normalize(token);
    const position = /^(?:blank|dropdown)?(\d+)$/.exec(normalized);
    const named = blanks.map((blank, index) => ({ blank, index })).filter(({ blank }) =>
      normalized && (normalize(blank.id) === normalized || normalize(blank.label) === normalized));
    const index = /^_+$/.test(token.trim()) ? null
      : position ? Number(position[1]) - 1 : named.length === 1 ? named[0].index : -1;
    return { start: match.index, length: match[0].length, index };
  });
  const reserved = new Set(matches.flatMap(({ index }) =>
    index !== null && index >= 0 && index < blanks.length ? [index] : []));
  const available = blanks.map((_, index) => index).filter(index => !reserved.has(index));
  const assigned = new Set<number>();
  const parts: TClozePart[] = [];
  let cursor = 0;
  for (const match of matches) {
    const index = match.index ?? available.shift();
    if (index === undefined || index < 0 || index >= blanks.length) continue;
    parts.push({ type: 'text', text: prompt.slice(cursor, match.start) }, { type: 'blank', index });
    cursor = match.start + match.length;
    assigned.add(index);
  }
  parts.push({ type: 'text', text: prompt.slice(cursor) });
  const isInline = assigned.size === blanks.length
    && parts.filter(part => part.type === 'blank').length === blanks.length;
  return { parts, isInline };
}
