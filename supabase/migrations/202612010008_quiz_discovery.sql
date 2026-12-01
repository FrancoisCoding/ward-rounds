BEGIN;

CREATE INDEX quiz_publications_search ON public.quiz_publications USING gin (
  to_tsvector('english', coalesce(snapshot->>'title', '') || ' ' ||
    coalesce(snapshot->>'description', '') || ' ' || coalesce((snapshot->'tags')::text, ''))
) WHERE withdrawn_at IS NULL;
CREATE INDEX quiz_publications_topic ON public.quiz_publications
  ((lower(snapshot->>'topic'))) WHERE withdrawn_at IS NULL;

CREATE FUNCTION public.search_public_quizzes(
  search_text text DEFAULT '', difficulty_filter text DEFAULT '',
  topic_filter text DEFAULT '', page_number integer DEFAULT 1
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF search_text IS NULL OR length(search_text) > 160
    OR difficulty_filter IS NULL OR difficulty_filter NOT IN ('', 'easy', 'medium', 'hard')
    OR topic_filter IS NULL OR length(topic_filter) > 80
    OR page_number IS NULL OR page_number NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Invalid discovery filters' USING ERRCODE = '22023';
  END IF;
  WITH matches AS (
    SELECT publication.quiz_id, publication.published_at,
      public.read_public_quiz(publication.quiz_id) AS details
    FROM public.quiz_publications AS publication
    WHERE publication.withdrawn_at IS NULL
      AND (difficulty_filter = '' OR publication.difficulty = difficulty_filter)
      AND (topic_filter = '' OR lower(publication.snapshot->>'topic') = lower(topic_filter))
      AND (btrim(search_text) = '' OR
        to_tsvector('english', coalesce(publication.snapshot->>'title', '') || ' ' ||
          coalesce(publication.snapshot->>'description', '') || ' ' ||
          coalesce((publication.snapshot->'tags')::text, ''))
        @@ websearch_to_tsquery('english', search_text))
  ), page AS (
    SELECT quiz_id, published_at, details FROM matches
    ORDER BY published_at DESC, quiz_id
    LIMIT 12 OFFSET ((page_number - 1) * 12)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM matches),
    'items', coalesce((SELECT jsonb_agg(details || jsonb_build_object('id', quiz_id)
      ORDER BY published_at DESC, quiz_id) FROM page),
      '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.search_public_quizzes(text, text, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_public_quizzes(text, text, text, integer)
  TO anon, authenticated;

COMMIT;
