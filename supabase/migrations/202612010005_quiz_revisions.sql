BEGIN;

ALTER TABLE public.quiz_generation_jobs
  ADD COLUMN current_revision integer NOT NULL DEFAULT 0 CHECK (current_revision >= 0);
GRANT SELECT (current_revision) ON public.quiz_generation_jobs TO authenticated;

CREATE TABLE public.quiz_revisions (
  quiz_id uuid NOT NULL REFERENCES public.quiz_generation_jobs (id) ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision >= 0),
  quiz jsonb NOT NULL CHECK (jsonb_typeof(quiz) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quiz_id, revision)
);

ALTER TABLE public.quiz_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_revisions FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.save_quiz_details(
  target_set uuid, target_quiz uuid, expected_revision integer, new_title text,
  new_description text, new_topic text, new_tags text[]
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  original_quiz jsonb;
  updated_quiz jsonb;
  revision_number integer;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;

  IF expected_revision IS NULL OR expected_revision < 0
    OR new_title IS NULL OR length(btrim(new_title)) NOT BETWEEN 1 AND 180
    OR new_description IS NULL OR length(new_description) > 800
    OR new_topic IS NULL OR length(new_topic) > 80
    OR new_tags IS NULL OR cardinality(new_tags) > 6
    OR EXISTS (
      SELECT FROM unnest(new_tags) AS tag
      WHERE tag IS NULL OR length(btrim(tag)) NOT BETWEEN 1 AND 32 OR strpos(tag, ',') <> 0
    )
    OR cardinality(new_tags) <> (SELECT count(DISTINCT lower(btrim(tag))) FROM unnest(new_tags) AS tag)
  THEN
    RAISE EXCEPTION 'Enter valid quiz details' USING ERRCODE = '22023';
  END IF;

  SELECT job.quiz, job.current_revision INTO original_quiz, revision_number
  FROM public.quiz_generation_jobs AS job
  WHERE job.id = target_quiz AND job.study_set_id = target_set AND job.owner_id = actor
    AND job.status = 'completed' AND job.quiz IS NOT NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz not found' USING ERRCODE = 'P0002';
  END IF;
  IF revision_number <> expected_revision THEN
    RAISE EXCEPTION 'The quiz was edited in another tab' USING ERRCODE = 'PT409';
  END IF;

  updated_quiz := original_quiz || jsonb_build_object(
    'title', btrim(new_title),
    'description', btrim(new_description),
    'topic', btrim(new_topic),
    'tags', ARRAY(SELECT btrim(tag) FROM unnest(new_tags) AS tag)
  );
  IF updated_quiz = original_quiz THEN RETURN revision_number; END IF;

  INSERT INTO public.quiz_revisions (quiz_id, revision, quiz)
  VALUES (target_quiz, revision_number, original_quiz)
  ON CONFLICT (quiz_id, revision) DO NOTHING;

  revision_number := revision_number + 1;
  INSERT INTO public.quiz_revisions (quiz_id, revision, quiz)
  VALUES (target_quiz, revision_number, updated_quiz);

  UPDATE public.quiz_generation_jobs AS job
  SET quiz = updated_quiz, current_revision = revision_number, updated_at = now()
  WHERE job.id = target_quiz AND job.owner_id = actor;

  RETURN revision_number;
END;
$$;

REVOKE ALL ON FUNCTION public.save_quiz_details(uuid, uuid, integer, text, text, text, text[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_quiz_details(uuid, uuid, integer, text, text, text, text[])
  TO authenticated;

COMMIT;
