BEGIN;

CREATE TABLE public.study_source_diagram_indexes (
  source_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  slide_media jsonb CHECK (
    slide_media IS NULL OR (
      jsonb_typeof(slide_media) = 'array' AND jsonb_array_length(slide_media) <= 250
    )
  ),
  PRIMARY KEY (source_id, owner_id),
  FOREIGN KEY (source_id, owner_id) REFERENCES public.study_sources (id, owner_id)
    ON DELETE CASCADE
);

CREATE TABLE public.study_source_diagram_media (
  source_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  media_index integer NOT NULL CHECK (media_index BETWEEN 0 AND 1999),
  mime text NOT NULL CHECK (mime IN ('image/png', 'image/jpeg', 'image/webp')),
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 4194304),
  PRIMARY KEY (source_id, owner_id, media_index),
  FOREIGN KEY (source_id, owner_id)
    REFERENCES public.study_source_diagram_indexes (source_id, owner_id) ON DELETE CASCADE
);

ALTER TABLE public.study_source_diagram_indexes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_source_diagram_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.study_source_diagram_indexes, public.study_source_diagram_media
  FROM PUBLIC, anon, authenticated;

COMMIT;
