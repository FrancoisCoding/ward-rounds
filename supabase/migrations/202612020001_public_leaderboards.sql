BEGIN;
CREATE FUNCTION public.quiz_ranking_key(playable jsonb) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT md5(jsonb_build_object(
    'scoringVersion', 1,
    'formatVersion', coalesce(playable->'formatVersion', '1'::jsonb),
    'questions', (SELECT jsonb_agg(
      question - 'rationale' - 'tip' - 'citations' - 'originalPrompt' - 'skill' - 'topic' - 'rubric'
      ORDER BY position)
      FROM jsonb_array_elements(playable->'questions') WITH ORDINALITY AS item(question, position))
  )::text);
$$;
REVOKE ALL ON FUNCTION public.quiz_ranking_key(jsonb) FROM PUBLIC, anon, authenticated;
ALTER TABLE public.quiz_publications
  ADD COLUMN ranking_key text, ADD COLUMN scoring_fingerprint text;
CREATE INDEX public_quiz_runs_publication ON public.public_quiz_runs(publication_id);
CREATE INDEX public_quiz_runs_board ON public.public_quiz_runs(quiz_id, publication_id, timed)
  WHERE completed_at IS NOT NULL AND revoked_at IS NULL;
UPDATE public.quiz_publications SET ranking_key = id::text;
UPDATE public.quiz_publications AS publication SET scoring_fingerprint = (
  SELECT public.quiz_ranking_key(run.quiz) FROM public.public_quiz_runs AS run
  WHERE run.publication_id = publication.id ORDER BY run.started_at DESC LIMIT 1
);

CREATE TABLE public.quiz_shared_scores (
  run_id uuid PRIMARY KEY REFERENCES public.public_quiz_runs(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 60),
  shared_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.quiz_shared_scores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_shared_scores FROM PUBLIC, anon, authenticated;

CREATE TABLE public.quiz_score_share_limits (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL DEFAULT now(),
  changes integer NOT NULL DEFAULT 0
);
ALTER TABLE public.quiz_score_share_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_score_share_limits FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.read_public_leaderboard(
  target_quiz uuid, timed_board boolean DEFAULT true, page_number integer DEFAULT 1
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  current_key text;
  result jsonb;
BEGIN
  IF timed_board IS NULL OR page_number IS NULL OR page_number NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Invalid board filters' USING ERRCODE = '22023';
  END IF;
  SELECT ranking_key INTO current_key FROM public.quiz_publications
  WHERE quiz_id = target_quiz AND withdrawn_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz is no longer public' USING ERRCODE = 'P0002'; END IF;

  WITH runs AS (
    SELECT run.id, run.owner_id, shared.display_name,
      (SELECT coalesce(sum((answer->>'score')::numeric
        + CASE WHEN timed_board THEN coalesce((answer->>'speedPoints')::numeric, 0)
          ELSE 0 END), 0)
        FROM jsonb_array_elements(run.answers) AS answer) AS points
    FROM public.public_quiz_runs AS run
    JOIN public.quiz_publications AS publication ON publication.id = run.publication_id
    JOIN public.quiz_shared_scores AS shared ON shared.run_id = run.id
    WHERE run.quiz_id = target_quiz AND publication.ranking_key = current_key
      AND run.timed = timed_board AND run.owner_id IS NOT NULL
      AND run.completed_at IS NOT NULL AND run.revoked_at IS NULL
  ), best AS (
    SELECT DISTINCT ON (owner_id) owner_id, display_name, points, id FROM runs
    ORDER BY owner_id, points DESC, id
  ), ranked AS (
    SELECT display_name, points, rank() OVER (ORDER BY points DESC) AS rank, owner_id, id
    FROM best
  ), page AS (
    SELECT display_name, points, rank, id FROM ranked ORDER BY points DESC, id
    LIMIT 20 OFFSET ((page_number - 1) * 20)
  )
  SELECT jsonb_build_object(
    'entries', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'displayName', display_name, 'points', points, 'rank', rank
    ) ORDER BY points DESC, id) FROM page), '[]'::jsonb),
    'hasMore', (SELECT count(*) FROM best) > page_number * 20,
    'sharedName', (SELECT display_name FROM best WHERE owner_id = (SELECT auth.uid())),
    'isSignedIn', (SELECT auth.uid()) IS NOT NULL
  ) INTO result;
  RETURN result;
END;
$$;

CREATE FUNCTION public.share_quiz_score(
  target_quiz uuid, target_run uuid, public_name text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  current_key text;
  saved public.public_quiz_runs;
  usage_count integer;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Sign in to share a score' USING ERRCODE = '42501'; END IF;
  IF public_name IS NULL OR length(btrim(public_name)) NOT BETWEEN 1 AND 60
    OR public_name ~* '[@<>[:cntrl:]]|://|www[.]' THEN
    RAISE EXCEPTION 'Enter a public display name' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(actor::text));
  SELECT ranking_key INTO current_key FROM public.quiz_publications
  WHERE quiz_id = target_quiz AND withdrawn_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz is no longer public' USING ERRCODE = 'P0002'; END IF;
  SELECT run.* INTO saved FROM public.public_quiz_runs AS run
  JOIN public.quiz_publications AS publication ON publication.id = run.publication_id
  WHERE run.id = target_run AND run.quiz_id = target_quiz AND run.owner_id = actor
    AND run.completed_at IS NOT NULL AND run.revoked_at IS NULL
    AND publication.ranking_key = current_key;
  IF NOT FOUND OR jsonb_array_length(saved.answers) <> jsonb_array_length(saved.quiz->'questions')
    OR NOT EXISTS (
      SELECT FROM jsonb_array_elements(saved.quiz->'questions') AS question
      WHERE question->>'format' <> 'short_response'
    ) THEN
    RAISE EXCEPTION 'Complete a run on the current quiz before sharing' USING ERRCODE = 'PT409';
  END IF;
  IF EXISTS (
    SELECT FROM public.quiz_shared_scores WHERE run_id = target_run AND display_name = btrim(public_name)
  ) THEN RETURN; END IF;
  INSERT INTO public.quiz_score_share_limits(owner_id, changes) VALUES (actor, 1)
  ON CONFLICT (owner_id) DO UPDATE SET
    changes = CASE WHEN quiz_score_share_limits.window_start < now() - interval '1 hour'
      THEN 1 ELSE quiz_score_share_limits.changes + 1 END,
    window_start = CASE WHEN quiz_score_share_limits.window_start < now() - interval '1 hour'
      THEN now() ELSE quiz_score_share_limits.window_start END
  RETURNING changes INTO usage_count;
  IF usage_count > 60 THEN
    RAISE EXCEPTION 'Try again after a short break' USING ERRCODE = 'PT429';
  END IF;
  UPDATE public.quiz_shared_scores AS shared SET display_name = btrim(public_name)
  FROM public.public_quiz_runs AS run, public.quiz_publications AS publication
  WHERE shared.run_id = run.id AND run.publication_id = publication.id
    AND run.owner_id = actor AND run.quiz_id = target_quiz AND run.timed = saved.timed
    AND publication.ranking_key = current_key;
  INSERT INTO public.quiz_shared_scores(run_id, display_name) VALUES (target_run, btrim(public_name))
  ON CONFLICT (run_id) DO UPDATE SET display_name = excluded.display_name;
END;
$$;

CREATE FUNCTION public.withdraw_quiz_score(target_quiz uuid, timed_board boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  current_key text;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  IF timed_board IS NULL THEN RAISE EXCEPTION 'Invalid board' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(actor::text));
  SELECT ranking_key INTO current_key FROM public.quiz_publications
  WHERE quiz_id = target_quiz AND withdrawn_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz is no longer public' USING ERRCODE = 'P0002'; END IF;
  DELETE FROM public.quiz_shared_scores AS shared USING public.public_quiz_runs AS run,
    public.quiz_publications AS publication
  WHERE shared.run_id = run.id AND run.publication_id = publication.id
    AND run.quiz_id = target_quiz AND run.owner_id = actor
    AND run.timed = timed_board AND publication.ranking_key = current_key;
END;
$$;

REVOKE ALL ON FUNCTION public.read_public_leaderboard(uuid, boolean, integer)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.share_quiz_score(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.withdraw_quiz_score(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_public_leaderboard(uuid, boolean, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.share_quiz_score(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_quiz_score(uuid, boolean) TO authenticated;
COMMIT;
