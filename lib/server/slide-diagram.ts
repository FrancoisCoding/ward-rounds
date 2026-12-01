import { posix } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'fflate';
import { z } from 'zod';

const MAX_XML_BYTES = 1024 * 1024;
const MAX_INDEX_XML_BYTES = 32 * MAX_XML_BYTES;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_INDEX_IMAGE_BYTES = 50 * 1024 * 1024;
const MAX_IMAGES = 8;
const MAX_SLIDES = 250;
const parser = new XMLParser({
  ignoreAttributes: false, processEntities: false, parseTagValue: false,
  transformTagName: name => name.split(':').at(-1) ?? name,
});
const decoder = new TextDecoder('utf-8', { fatal: true });
const fields = z.record(z.string(), z.json());
const slideIds = z.object({
  presentation: z.object({
    sldIdLst: z.object({ sldId: z.union([fields, z.array(fields).max(MAX_SLIDES)]) }),
  }),
});
const relationship = z.object({
  '@_Id': z.string(),
  '@_Target': z.string(),
  '@_TargetMode': z.string().optional(),
});
const relationshipList = z.object({
  Relationships: z.object({
    Relationship: z.union([relationship, z.array(z.json())]).optional(),
  }),
});

class SlideIndexLimit extends Error {}

function relationshipPath(file: string) {
  return posix.join(posix.dirname(file), '_rels', posix.basename(file) + '.rels');
}

function resolveTarget(origin: string, target: string) {
  return target.startsWith('/') ? posix.normalize(target.slice(1))
    : posix.normalize(posix.join(posix.dirname(origin), target));
}

function readParts(archive: Uint8Array, paths: Set<string>, entryLimit: number, total: number) {
  let expanded = 0;
  return unzipSync(archive, {
    filter: entry => {
      if (!paths.has(entry.name) || entry.originalSize > entryLimit) return false;
      expanded += entry.originalSize;
      if (expanded > total) throw new SlideIndexLimit();
      return true;
    },
  });
}

function relationships(xml: Uint8Array | undefined) {
  const result = xml && relationshipList.safeParse(parser.parse(decoder.decode(xml)));
  if (!result || !result.success) return new Map<string, string>();
  const entries = result.data.Relationships.Relationship ?? [];
  const links = new Map<string, string>();
  for (const item of Array.isArray(entries) ? entries : [entries]) {
    const { success, data } = relationship.safeParse(item);
    if (success && data['@_TargetMode'] !== 'External') links.set(data['@_Id'], data['@_Target']);
  }
  return links;
}

function slidePaths(archive: Uint8Array) {
  const presentation = 'ppt/presentation.xml';
  const manifest = relationshipPath(presentation);
  const files = readParts(archive, new Set([presentation, manifest]), MAX_XML_BYTES,
    MAX_INDEX_XML_BYTES);
  if (!files[presentation]) return [];
  const parsed = slideIds.safeParse(parser.parse(decoder.decode(files[presentation])));
  if (!parsed.success) return [];
  const ids = parsed.data.presentation.sldIdLst.sldId;
  const links = relationships(files[manifest]);
  return (Array.isArray(ids) ? ids : [ids]).map(entry => {
    const id = Object.entries(entry).find(([key]) => /^@_[\w.-]+:id$/.test(key))?.[1];
    const target = typeof id === 'string' && links.get(id);
    const path = target && resolveTarget(presentation, target);
    return path && /^ppt\/slides\/slide\d+\.xml$/.test(path) ? path : null;
  });
}

function slideMediaPaths(archive: Uint8Array, slides: (string | null)[]) {
  const parts = new Set(slides.flatMap(path => path ? [path, relationshipPath(path)] : []));
  const files = readParts(archive, parts, MAX_XML_BYTES, MAX_INDEX_XML_BYTES);
  return slides.map(slide => {
    if (!slide || !files[slide]) return [];
    const links = relationships(files[relationshipPath(slide)]);
    const paths = new Set<string>();
    const xml = decoder.decode(files[slide]);
    for (const match of xml.matchAll(/<[\w.-]+:blip\b[^<>]*?\s[\w.-]+:embed=["']([^"']+)["']/g)) {
      const target = links.get(match[1]);
      const path = target && resolveTarget(slide, target);
      if (path && /^ppt\/media\/[\w.-]+\.(?:png|jpe?g|webp)$/i.test(path)) paths.add(path);
      if (paths.size === MAX_IMAGES) break;
    }
    return [...paths];
  });
}

function imageMime(bytes: Uint8Array) {
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) {
    return 'image/png';
  }
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if ([82, 73, 70, 70].every((byte, index) => bytes[index] === byte)
    && [87, 69, 66, 80].every((byte, index) => bytes[index + 8] === byte)) return 'image/webp';
  return null;
}

interface ISlideMedia {
  bytes: Uint8Array;
  mime: NonNullable<ReturnType<typeof imageMime>>;
}

function readSlideMedia(archive: Uint8Array, orderedPaths: string[][]) {
  const media: ISlideMedia[] = [];
  const paths = new Set(orderedPaths.flat());
  const files = readParts(archive, paths, MAX_IMAGE_BYTES, MAX_INDEX_IMAGE_BYTES);
  const indices = new Map<string, number>();
  for (const path of paths) {
    const bytes = files[path];
    const mime = bytes && imageMime(bytes);
    if (!mime) continue;
    indices.set(path, media.length);
    media.push({ bytes, mime });
  }
  const slides = orderedPaths.map(paths => paths.flatMap(path => {
    const index = indices.get(path);
    return index === undefined ? [] : [index];
  }));
  return { media, slides };
}

/** Read supported embedded raster images once, sharing assets referenced by multiple slides. */
export function indexSlideDiagrams(archive: Uint8Array) {
  try {
    return readSlideMedia(archive, slideMediaPaths(archive, slidePaths(archive)));
  } catch (error) {
    if (error instanceof SlideIndexLimit) return null;
    throw error;
  }
}

/** Read one slide for a deck that exceeds the indexing budget. */
export function extractSlideDiagram(archive: Uint8Array, position: number, index: number) {
  const path = slidePaths(archive)[position - 1];
  if (!path) return null;
  const { media } = readSlideMedia(archive, slideMediaPaths(archive, [path]));
  const image = media[index];
  return image ? { ...image, count: media.length } : null;
}
