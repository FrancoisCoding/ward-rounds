import { inspectSourceText } from '../source-text';
import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'fflate';
import { getDocumentProxy } from 'unpdf';
import { z } from 'zod';
import {
  MAX_NOTE_LENGTH, sourceMimeType, type ISourceSection, type IStudySource,
} from '@/lib/study-contract';

const decoder = new TextDecoder('utf-8', { fatal: true });
const parser = new XMLParser({
  ignoreAttributes: false,
  parseTagValue: false,
  processEntities: false,
  transformTagName: name => name.split(':').at(-1) ?? name,
});
const MAX_EXTRACTED_TEXT = 500_000;

interface IExtractedSource {
  kind: IStudySource['kind'];
  mimeType: string;
  sections: ISourceSection[];
}

function section(position: number, label: string, body?: string): ISourceSection {
  const text = body?.replace(/\u0000/g, '').trim();
  if (text && text.length > MAX_NOTE_LENGTH) {
    throw new Error('A source section exceeds the text limit.');
  }
  return {
    position,
    label,
    body: text || null,
    status: !text ? 'needs_visual_read'
      : inspectSourceText(text).quality === 'unreadable' ? 'unreadable' : 'ready',
  };
}

export function extractNote(text: string): IExtractedSource {
  return { kind: 'text', mimeType: 'text/plain', sections: [section(1, 'Notes', text)] };
}

function extractSlides(data: Uint8Array) {
  let expandedSize = 0;
  let slideCount = 0;
  const files = unzipSync(data, {
    filter: (entry) => {
      const isSlide = /^ppt\/slides\/slide\d+\.xml$/.test(entry.name);
      if (isSlide && ++slideCount > 250) throw new Error('Too many slides.');
      if (!isSlide && entry.name !== 'ppt/presentation.xml'
        && entry.name !== 'ppt/_rels/presentation.xml.rels') return false;
      expandedSize += entry.originalSize;
      if (expandedSize > 16 * 1024 * 1024 || entry.originalSize > 1024 * 1024) {
        throw new Error('Presentation exceeds the expanded size limit.');
      }
      return true;
    },
  });

  const attributes = z.record(z.string(), z.json());
  const manifest = z.object({
    presentation: z.object({
      sldIdLst: z.object({ sldId: z.union([attributes, z.array(attributes).max(250)]) }),
    }),
  }).safeParse(parser.parse(decoder.decode(files['ppt/presentation.xml'])));
  const links = z.object({
    Relationships: z.object({ Relationship: z.union([attributes, z.array(attributes)]) }),
  }).safeParse(parser.parse(decoder.decode(files['ppt/_rels/presentation.xml.rels'])));
  if (!manifest.success || !links.success) throw new Error('Presentation has no readable slide list.');
  const orderedSlides = [manifest.data.presentation.sldIdLst.sldId].flat();
  const relations = new Map([links.data.Relationships.Relationship].flat().flatMap(entry => {
    const id = entry['@_Id'];
    const target = entry['@_Target'];
    return typeof id === 'string' && typeof target === 'string'
      && entry['@_TargetMode'] !== 'External' ? [[id, target] as const] : [];
  }));

  return orderedSlides.map((slide, index) => {
    const relationshipId = Object.entries(slide)
      .find(([attribute]) => /^@_[\w.-]+:id$/.test(attribute))?.[1];
    const target = typeof relationshipId === 'string' ? relations.get(relationshipId) : null;
    const path = typeof target === 'string'
      ? target.startsWith('/') ? target.slice(1) : `ppt/${target}`
      : '';
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(path) || !files[path]) {
      return { ...section(index + 1, `Slide ${index + 1}`), status: 'unreadable' } as const;
    }
    const xml = decoder.decode(files[path]);
    const values = Array.from(
      xml.matchAll(/<([\w.-]+:t)(?:\s[^>]*)?>([^<]*)<\/\1>/g),
      match => match[2].replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, decodeEntity),
    );
    const extracted = section(index + 1, `Slide ${index + 1}`, values.join('\n'));
    return /<[\w.-]+:(?:pic|graphicFrame)\b/.test(xml)
      && extracted.status !== 'unreadable' ? { ...extracted, status: 'needs_visual_read' } as const
      : extracted;
  });
}

function decodeEntity(original: string, reference: string) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  if (Object.hasOwn(named, reference)) return named[reference as keyof typeof named];
  const point = reference.startsWith('#x')
    ? Number.parseInt(reference.slice(2), 16)
    : Number.parseInt(reference.slice(1), 10);
  return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
    ? String.fromCodePoint(point) : original;
}

async function extractPages(data: Uint8Array) {
  const document = await getDocumentProxy(data, { maxImageSize: 16_777_216 });
  const sections: ISourceSection[] = [];
  let totalLength = 0;
  try {
    if (document.numPages > 250) throw new Error('Choose a shorter PDF excerpt.');
    for (let position = 1; position <= document.numPages; position += 1) {
      const page = await document.getPage(position);
      const reader = page.streamTextContent().getReader();
      let text = '';
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          for (const item of value.items) {
            if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ');
            if (text.length > MAX_NOTE_LENGTH || totalLength + text.length > MAX_EXTRACTED_TEXT) {
              await reader.cancel();
              throw new Error('Choose a shorter PDF excerpt.');
            }
          }
        }
      } finally {
        reader.releaseLock();
        page.cleanup();
      }
      totalLength += text.length;
      sections.push(section(position, `Page ${position}`, text));
    }
    return sections;
  } finally {
    await document.loadingTask.destroy();
  }
}

function matchesPrefix(data: Uint8Array, prefix: number[]) {
  return prefix.every((byte, index) => data[index] === byte);
}

export async function extractFile(file: File): Promise<IExtractedSource> {
  return extractSourceBytes(file.name, new Uint8Array(await file.arrayBuffer()));
}

export async function extractSourceBytes(filename: string, data: Uint8Array): Promise<IExtractedSource> {
  const extension = filename.split('.').at(-1)?.toLowerCase() ?? '';
  const mimeType = sourceMimeType(filename);
  if (!mimeType) throw new Error('Unsupported file type.');
  if (extension === 'txt') {
    const text = decoder.decode(data);
    if (!text.trim() || text.includes('\u0000')) throw new Error('Expected plain text.');
    return extractNote(text);
  }
  if (extension === 'pdf' && matchesPrefix(data, [37, 80, 68, 70, 45])) {
    return { kind: 'pdf', mimeType, sections: await extractPages(data) };
  }
  if (extension === 'pptx' && matchesPrefix(data, [80, 75, 3, 4])) {
    return { kind: 'pptx', mimeType, sections: extractSlides(data) };
  }

  const isImage = ((extension === 'jpg' || extension === 'jpeg')
      && matchesPrefix(data, [255, 216, 255]))
    || (extension === 'png' && matchesPrefix(data, [137, 80, 78, 71, 13, 10, 26, 10]))
    || (extension === 'webp' && matchesPrefix(data, [82, 73, 70, 70])
      && matchesPrefix(data.subarray(8), [87, 69, 66, 80]));
  if (isImage) return { kind: 'image', mimeType, sections: [section(1, 'Image')] };
  throw new Error('The file type does not match its contents.');
}
