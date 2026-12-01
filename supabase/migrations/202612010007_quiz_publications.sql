BEGIN;

CREATE TABLE public.quiz_publications (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quiz_id uuid NOT NULL REFERENCES public.quiz_generation_jobs (id) ON DELETE CASCADE,
  private_revision integer NOT NULL CHECK (private_revision >= 0),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 60),
  difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  published_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz
);

CREATE UNIQUE INDEX quiz_publications_active
  ON public.quiz_publications (quiz_id) WHERE withdrawn_at IS NULL;
CREATE INDEX quiz_publications_quiz_history ON public.quiz_publications (quiz_id);

ALTER TABLE public.quiz_publications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_publications FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.read_public_quiz(target_quiz uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'title', publication.snapshot->>'title',
    'description', publication.snapshot->>'description',
    'topic', publication.snapshot->>'topic',
    'tags', publication.snapshot->'tags',
    'questionCount', jsonb_array_length(publication.snapshot->'questions'),
    'difficulty', publication.difficulty,
    'displayName', publication.display_name
  )
  FROM public.quiz_publications AS publication
  WHERE publication.quiz_id = target_quiz AND publication.withdrawn_at IS NULL;
$$;

CREATE FUNCTION public.read_own_quiz_publication(target_set uuid, target_quiz uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', publication.id,
    'privateRevision', publication.private_revision,
    'displayName', publication.display_name
  )
  FROM public.quiz_publications AS publication
  JOIN public.quiz_generation_jobs AS job ON job.id = publication.quiz_id
  WHERE job.id = target_quiz AND job.study_set_id = target_set
    AND job.owner_id = (SELECT auth.uid()) AND publication.withdrawn_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.read_public_quiz(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.read_own_quiz_publication(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_public_quiz(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_own_quiz_publication(uuid, uuid) TO authenticated;

COMMIT;
