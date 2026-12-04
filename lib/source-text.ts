interface ISourceTextInspection {
  text: string;
  quality: 'readable' | 'recovered' | 'unreadable';
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
const cp1252Overrides = [
  0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152,
  0x8d, 0x17d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122,
  0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178,
];
const bytesByCharacter = new Map(
  cp1252Overrides.map((point, index) => [String.fromCodePoint(point), 0x80 + index]),
);

function recoverEncodedRun(value: string) {
  const bytes = Array.from(
    value,
    (character) => bytesByCharacter.get(character) ?? character.charCodeAt(0),
  );
  if (bytes.some((byte) => byte > 255)) return value;
  try {
    return utf8.decode(Uint8Array.from(bytes));
  } catch {
    return value;
  }
}

/** Inspect extraction artifacts without guessing clinical wording or rewriting stored material. */
export function inspectSourceText(value: string): ISourceTextInspection {
  let text = value;
  for (let pass = 0; pass < 3; pass++) {
    const recovered = text.replace(/(?:Ã.|Â.|â..|ð...)+/gu, recoverEncodedRun);
    if (recovered === text) break;
    text = recovered;
  }
  const hasUnresolvedEncoding = text.replace(/(?:Ã.|Â.|â..|ð...)+/gu, recoverEncodedRun) !== text;
  const hasInvalidCharacters = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd]/u.test(
    text,
  );
  const hasUnmappedGlyphs = (text.match(/[\ue000-\uf8ff]/gu) ?? []).length >= 3;
  const hasSubstitutedWord = (text.match(/[\p{L}\p{N}]+/gu) ?? []).some((word) => {
    const unusualLatin = (word.match(/[\u0180-\u024f]/gu) ?? []).length;
    const extendedLatin = (word.match(/[\u0100-\u024f]/gu) ?? []).length;
    return unusualLatin >= 3 && extendedLatin >= 6 && extendedLatin / word.length > 0.6;
  });
  return {
    text,
    quality:
      hasUnresolvedEncoding || hasInvalidCharacters || hasUnmappedGlyphs || hasSubstitutedWord
        ? 'unreadable'
        : text === value
          ? 'readable'
          : 'recovered',
  };
}
