BEGIN;
CREATE TABLE public.quiz_likes (
  quiz_id uuid NOT NULL REFERENCES public.quiz_generation_jobs(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  liked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quiz_id, owner_id)
);
CREATE INDEX quiz_likes_recent ON public.quiz_likes(quiz_id, liked_at DESC);
CREATE TABLE public.quiz_like_limits (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL DEFAULT now(),
  changes integer NOT NULL DEFAULT 0
);
ALTER TABLE public.quiz_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_like_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_likes, public.quiz_like_limits FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.read_quiz_likes(target_quiz uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
BEGIN
  IF NOT EXISTS (
    SELECT FROM public.quiz_publications WHERE quiz_id = target_quiz AND withdrawn_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Quiz is no longer public' USING ERRCODE = 'P0002';
  END IF;
  RETURN jsonb_build_object(
    'count', (SELECT count(*) FROM public.quiz_likes WHERE quiz_id = target_quiz),
    'hasLiked', EXISTS (
      SELECT FROM public.quiz_likes WHERE quiz_id = target_quiz AND owner_id = actor
    ),
    'canLike', actor IS NOT NULL
  );
END;
$$;

CREATE FUNCTION public.set_quiz_like(target_quiz uuid, should_like boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  already_liked boolean;
  usage_count integer;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Sign in to like a quiz' USING ERRCODE = '42501';
  END IF;
  IF should_like IS NULL THEN
    RAISE EXCEPTION 'Choose a like action' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(actor::text));
  PERFORM 1 FROM public.quiz_publications
    WHERE quiz_id = target_quiz AND withdrawn_at IS NULL FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz is no longer public' USING ERRCODE = 'P0002';
  END IF;
  SELECT EXISTS (
    SELECT FROM public.quiz_likes WHERE quiz_id = target_quiz AND owner_id = actor
  ) INTO already_liked;
  IF already_liked = should_like THEN RETURN public.read_quiz_likes(target_quiz); END IF;

  INSERT INTO public.quiz_like_limits (owner_id, changes) VALUES (actor, 1)
  ON CONFLICT (owner_id) DO UPDATE SET
    changes = CASE WHEN quiz_like_limits.window_start < now() - interval '1 hour'
      THEN 1 ELSE quiz_like_limits.changes + 1 END,
    window_start = CASE WHEN quiz_like_limits.window_start < now() - interval '1 hour'
      THEN now() ELSE quiz_like_limits.window_start END
  RETURNING changes INTO usage_count;
  IF usage_count > 60 THEN
    RAISE EXCEPTION 'Try again after a short break' USING ERRCODE = 'PT429';
  END IF;

  IF should_like THEN
    INSERT INTO public.quiz_likes (quiz_id, owner_id) VALUES (target_quiz, actor)
    ON CONFLICT (quiz_id, owner_id) DO NOTHING;
  ELSE
    DELETE FROM public.quiz_likes WHERE quiz_id = target_quiz AND owner_id = actor;
  END IF;
  RETURN public.read_quiz_likes(target_quiz);
END;
$$;
REVOKE ALL ON FUNCTION public.read_quiz_likes(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_quiz_like(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_quiz_likes(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_quiz_like(uuid, boolean) TO authenticated;
COMMIT;
