BEGIN;
ALTER TABLE public.quiz_generation_jobs
  ADD COLUMN metadata_version integer NOT NULL DEFAULT 0;
GRANT SELECT (metadata_version) ON public.quiz_generation_jobs TO authenticated;

CREATE FUNCTION public.save_quiz_creator_details(
  target_set uuid, target_quiz uuid, expected_revision integer, new_title text,
  new_description text, new_topic text, new_tags text[],
  new_author text DEFAULT NULL, expected_metadata_version integer DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  original_quiz jsonb;
  updated_quiz jsonb;
  revision_number integer;
  metadata_number integer;
  changes_revision boolean;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;

  IF (new_author IS NOT NULL AND (length(btrim(new_author)) > 60
      OR new_author ~ '[@<>[:cntrl:]]|://|www[.]'))
    OR expected_revision IS NULL OR expected_revision < 0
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

  SELECT job.quiz, job.current_revision, job.metadata_version
  INTO original_quiz, revision_number, metadata_number
  FROM public.quiz_generation_jobs AS job
  WHERE job.id = target_quiz AND job.study_set_id = target_set AND job.owner_id = actor
    AND job.status = 'completed' AND job.quiz IS NOT NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz not found' USING ERRCODE = 'P0002';
  END IF;
  IF revision_number <> expected_revision OR (expected_metadata_version IS NOT NULL
    AND metadata_number <> expected_metadata_version) THEN
    RAISE EXCEPTION 'The quiz was edited in another tab' USING ERRCODE = 'PT409';
  END IF;

  updated_quiz := original_quiz || jsonb_build_object(
    'title', btrim(new_title),
    'description', btrim(new_description),
    'topic', btrim(new_topic),
    'tags', ARRAY(SELECT btrim(tag) FROM unnest(new_tags) AS tag)
  );
  IF new_author IS NOT NULL THEN
    updated_quiz := updated_quiz || jsonb_build_object('author', btrim(new_author));
  END IF;
  IF updated_quiz = original_quiz THEN
    RETURN jsonb_build_object('revision', revision_number, 'metadataVersion', metadata_number);
  END IF;
  changes_revision := original_quiz->>'title' IS DISTINCT FROM updated_quiz->>'title'
    OR coalesce(original_quiz->>'topic', '') IS DISTINCT FROM updated_quiz->>'topic'
    OR coalesce(original_quiz->'tags', '[]'::jsonb) IS DISTINCT FROM updated_quiz->'tags';
  IF changes_revision THEN

    INSERT INTO public.quiz_revisions (quiz_id, revision, quiz)
    VALUES (target_quiz, revision_number, original_quiz)
    ON CONFLICT (quiz_id, revision) DO NOTHING;

    revision_number := revision_number + 1;
    INSERT INTO public.quiz_revisions (quiz_id, revision, quiz)
    VALUES (target_quiz, revision_number, updated_quiz);
  END IF;

  IF original_quiz->>'description' IS DISTINCT FROM updated_quiz->>'description' THEN
    UPDATE public.quiz_publications SET snapshot = jsonb_set(snapshot, '{description}',
      to_jsonb(regexp_replace(btrim(new_description),
        '\m(https?://|ftp://|www[.])[^[:space:]<>()\[\]{}]+', '[link removed]', 'gi')))
    WHERE quiz_id = target_quiz AND withdrawn_at IS NULL;
  END IF;
  IF new_author IS NOT NULL AND btrim(new_author) <> '' THEN
    UPDATE public.quiz_publications SET display_name = btrim(new_author)
    WHERE quiz_id = target_quiz AND withdrawn_at IS NULL;
  ELSIF new_author IS NOT NULL AND EXISTS (
    SELECT FROM public.quiz_publications WHERE quiz_id = target_quiz AND withdrawn_at IS NULL
  ) THEN
    RAISE EXCEPTION 'A public quiz needs an author name' USING ERRCODE = '22023';
  END IF;

  metadata_number := metadata_number + 1;
  UPDATE public.quiz_generation_jobs AS job
  SET quiz = updated_quiz, current_revision = revision_number,
    metadata_version = metadata_number, updated_at = now()
  WHERE job.id = target_quiz AND job.owner_id = actor;

  RETURN jsonb_build_object('revision', revision_number, 'metadataVersion', metadata_number);
END;
$$;

REVOKE ALL ON FUNCTION public.save_quiz_creator_details(uuid, uuid, integer, text, text, text, text[], text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_quiz_creator_details(uuid, uuid, integer, text, text, text, text[], text, integer)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.save_quiz_details(
  target_set uuid, target_quiz uuid, expected_revision integer, new_title text,
  new_description text, new_topic text, new_tags text[]
) RETURNS integer LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$
  SELECT (public.save_quiz_creator_details(target_set, target_quiz, expected_revision,
    new_title, new_description, new_topic, new_tags)->>'revision')::integer;
$$;

COMMIT;
