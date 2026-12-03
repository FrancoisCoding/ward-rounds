BEGIN;

CREATE OR REPLACE FUNCTION public.search_public_quizzes(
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
    'items', coalesce((SELECT jsonb_agg(details || jsonb_build_object('id', quiz_id, 'likes', (SELECT count(*) FROM public.quiz_likes AS liked WHERE liked.quiz_id = page.quiz_id))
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

CREATE OR REPLACE FUNCTION public.read_featured_quizzes(window_days integer DEFAULT 7) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF window_days IS NULL OR window_days NOT IN (7, 30) THEN
    RAISE EXCEPTION 'Choose a weekly or monthly window' USING ERRCODE = '22023';
  END IF;
  WITH completions AS (
    SELECT run.quiz_id, count(DISTINCT run.owner_id) AS players
    FROM public.public_quiz_runs AS run
    JOIN public.quiz_publications AS publication
      ON publication.quiz_id = run.quiz_id AND publication.withdrawn_at IS NULL
    WHERE run.owner_id IS NOT NULL AND run.revoked_at IS NULL
      AND run.completed_at >= now() - make_interval(days => window_days)
      AND run.completed_at <= now()
      AND jsonb_array_length(run.answers) = jsonb_array_length(run.quiz->'questions')
      AND run.cursor = jsonb_array_length(run.quiz->'questions') - 1
      AND EXISTS (
        SELECT FROM jsonb_array_elements(run.quiz->'questions') AS question
        WHERE question->>'format' <> 'short_response'
      )
    GROUP BY run.quiz_id
  ), ranked AS (
    SELECT completions.quiz_id, completions.players, (
      SELECT count(*) FROM public.quiz_likes AS liked
      WHERE liked.quiz_id = completions.quiz_id
        AND liked.liked_at >= now() - make_interval(days => window_days)
        AND liked.liked_at <= now()
    ) AS likes
    FROM completions
  ), featured AS (
    SELECT quiz_id, players, likes FROM ranked
    ORDER BY players DESC, likes DESC, quiz_id LIMIT 6
  )
  SELECT coalesce(jsonb_agg(
    public.read_public_quiz(quiz_id) || jsonb_build_object(
      'id', quiz_id, 'players', players, 'likes',
      (SELECT count(*) FROM public.quiz_likes AS liked WHERE liked.quiz_id = featured.quiz_id)
    ) ORDER BY players DESC, likes DESC, quiz_id
  ), '[]'::jsonb) INTO result FROM featured;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.read_featured_quizzes(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_featured_quizzes(integer) TO anon, authenticated;

COMMIT;
