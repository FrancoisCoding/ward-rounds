export const MAX_SOURCE_BYTES = 6 * 1024 * 1024;
export const MAX_NOTE_LENGTH = 30000;
export const SUPPORTED_FILES = '.pdf,.pptx,.jpg,.jpeg,.png,.webp,.txt';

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
  }[];
}

export interface ISourceSection {
  position: number;
  label: string;
  body: string | null;
  status: IStudySource['study_source_sections'][number]['status'];
}
