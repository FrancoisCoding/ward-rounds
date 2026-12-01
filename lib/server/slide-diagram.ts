import { posix } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'fflate';

const MAX_XML_BYTES = 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGES = 8;
const parser = new XMLParser({
  ignoreAttributes: false, processEntities: false, parseTagValue: false,
  transformTagName: name => name.split(':').at(-1) ?? name,
});
const decoder = new TextDecoder('utf-8', { fatal: true });

function relationshipPath(file: string) {
  return posix.join(posix.dirname(file), '_rels', posix.basename(file) + '.rels');
}

function resolveTarget(origin: string, target: string) {
  return target.startsWith('/') ? posix.normalize(target.slice(1))
    : posix.normalize(posix.join(posix.dirname(origin), target));
}

function getXml(archive: Uint8Array, paths: string[]) {
  return unzipSync(archive, {
    filter: file => paths.includes(file.name) && file.originalSize <= MAX_XML_BYTES,
  });
}

function relationships(xml: Uint8Array | undefined) {
  const items: { '@_Id'?: string; '@_Target'?: string; '@_TargetMode'?: string }[] = xml
    ? [parser.parse(decoder.decode(xml)).Relationships?.Relationship ?? []].flat() : [];
  return new Map(items.flatMap(item => item['@_Id'] && item['@_Target']
    && item['@_TargetMode'] !== 'External' ? [[item['@_Id'], item['@_Target']]] : []));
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

export function extractSlideDiagram(archive: Uint8Array, position: number, index: number) {
  const presentation = 'ppt/presentation.xml';
  const manifest = relationshipPath(presentation);
  const files = getXml(archive, [presentation, manifest]);
  if (!files[presentation]) return null;
  const nodes = parser.parse(decoder.decode(files[presentation])).presentation?.sldIdLst?.sldId;
  const entry = nodes && [nodes].flat()[position - 1];
  if (!entry) return null;
  const relationship = Object.entries(entry)
    .find(([key]) => /^@_[\w.-]+:id$/.test(key))?.[1];
  if (typeof relationship !== 'string') return null;
  const target = relationships(files[manifest]).get(relationship);
  if (!target) return null;
  const slide = resolveTarget(presentation, target);
  if (!/^ppt\/slides\/slide\d+\.xml$/.test(slide)) return null;
  const slideManifest = relationshipPath(slide);
  const assets = getXml(archive, [slide, slideManifest]);
  if (!assets[slide]) return null;
  const links = relationships(assets[slideManifest]);
  const paths = [...new Set(Array.from(decoder.decode(assets[slide])
    .matchAll(/<[\w.-]+:blip\b[^>]*?\s[\w.-]+:embed=["']([^"']+)["']/g), match => {
    const targetPath = links.get(match[1]);
    return targetPath && resolveTarget(slide, targetPath);
  }).filter((item): item is string => Boolean(item
    && /^ppt\/media\/[\w.-]+\.(?:png|jpe?g|webp)$/i.test(item))))].slice(0, MAX_IMAGES);
  const images = unzipSync(archive, {
    filter: item => paths.includes(item.name) && item.originalSize <= MAX_IMAGE_BYTES,
  });
  const supported = paths.flatMap(path => {
    const bytes = images[path];
    const mime = bytes && imageMime(bytes);
    return mime ? [{ bytes, mime }] : [];
  });
  const diagram = supported[index];
  return diagram ? { ...diagram, count: supported.length } : null;
}
