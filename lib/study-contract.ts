import { z } from 'zod';

export const MAX_SOURCE_BYTES = 50_000_000;
export const INLINE_SOURCE_BYTES = 6 * 1024 * 1024;
export const UPLOAD_CHUNK_BYTES = 6 * 1024 * 1024;
export const STUDY_MATERIALS_BUCKET = 'study-materials';
export const MAX_NOTE_LENGTH = 30000;
export const MAX_SOURCE_TITLE_LENGTH = 200;
export const SUPPORTED_FILES = '.pdf,.pptx,.jpg,.jpeg,.png,.webp,.txt';

const sourceMimeTypes: Record<string, string> = {
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  txt: 'text/plain',
};

export function sourceMimeType(filename: string) {
  const extension = filename.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
  return extension && Object.hasOwn(sourceMimeTypes, extension) ? sourceMimeTypes[extension] : null;
}

export const sourceUploadTicketSchema = z.discriminatedUnion('isStored', [
  z.object({ id: z.string(), isStored: z.literal(true) }),
  z.object({
    id: z.string(),
    isStored: z.literal(false),
    endpoint: z.string(),
    path: z.string(),
    token: z.string(),
    publishableKey: z.string(),
    contentType: z.string(),
  }),
]);
export type TSourceUploadTicket = z.infer<typeof sourceUploadTicketSchema>;

export const studySetSchema = z.object({
  id: z.string(),
  title: z.string(),
  created_at: z.string(),
});
export type IStudySet = z.infer<typeof studySetSchema>;

export const sourceSelectionSchema = z.object({
  id: z.string(),
  is_selected: z.boolean(),
});

export const sourceTitleSchema = z.string().trim().min(1).max(MAX_SOURCE_TITLE_LENGTH)
  .refine(value => !value.includes('\0'));

export const sourceRenameSchema = z.object({
  id: z.uuid(),
  title: sourceTitleSchema,
}).strict();

const studySourceSchema = sourceSelectionSchema.extend({
  title: z.string(),
  kind: z.enum(['text', 'pdf', 'pptx', 'image']),
  study_source_sections: z.array(z.object({
    label: z.string(),
    position: z.number(),
    status: z.enum(['ready', 'needs_visual_read', 'unreadable']),
    has_text: z.boolean(),
  })),
});
export type IStudySource = z.infer<typeof studySourceSchema>;

export const setDetailsSchema = studySetSchema.extend({
  study_sources: z.array(studySourceSchema),
});

export interface ISourceSection {
  position: number;
  label: string;
  body: string | null;
  status: IStudySource['study_source_sections'][number]['status'];
}


/** Count extracted text only when its section has not been flagged as unreadable. */
export function hasReadableSourceText(section: Pick<
  IStudySource['study_source_sections'][number], 'has_text' | 'status'
>) {
  return section.has_text && section.status !== 'unreadable';
}
