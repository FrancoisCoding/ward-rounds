export const MAX_SOURCE_BYTES = 50_000_000;
export const INLINE_SOURCE_BYTES = 6 * 1024 * 1024;
export const UPLOAD_CHUNK_BYTES = 6 * 1024 * 1024;
export const STUDY_MATERIALS_BUCKET = 'study-materials';
export const MAX_NOTE_LENGTH = 30000;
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

export type TSourceUploadTicket =
  | { id: string; isStored: true }
  | {
    id: string;
    isStored: false;
    endpoint: string;
    path: string;
    token: string;
    publishableKey: string;
    contentType: string;
  };

export interface IStudySet {
  id: string;
  title: string;
  created_at: string;
}

export interface IStudySource {
  id: string;
  title: string;
  kind: 'text' | 'pdf' | 'pptx' | 'image';
  is_selected: boolean;
  study_source_sections: {
    label: string;
    position: number;
    status: 'ready' | 'needs_visual_read' | 'unreadable';
    has_text: boolean;
  }[];
}

export interface ISourceSection {
  position: number;
  label: string;
  body: string | null;
  status: IStudySource['study_source_sections'][number]['status'];
}
