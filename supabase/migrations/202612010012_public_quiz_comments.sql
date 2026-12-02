BEGIN;
ALTER TABLE public.quiz_generation_jobs ADD COLUMN comments_enabled boolean NOT NULL DEFAULT true;

CREATE TABLE public.quiz_comments (
  id uuid PRIMARY KEY,
  quiz_id uuid NOT NULL REFERENCES public.quiz_generation_jobs(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  publication_id integer NOT NULL REFERENCES public.quiz_publications(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 60),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX quiz_comments_page ON public.quiz_comments(quiz_id, created_at DESC, id DESC);
CREATE TABLE public.quiz_comment_limits (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL DEFAULT now(),
  changes integer NOT NULL DEFAULT 0
);
ALTER TABLE public.quiz_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_comment_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_comments, public.quiz_comment_limits FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.read_quiz_comments(
  target_quiz uuid, before_time timestamptz DEFAULT NULL, before_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  enabled boolean;
  creator uuid;
  result jsonb;
BEGIN
  SELECT job.comments_enabled, job.owner_id INTO enabled, creator
  FROM public.quiz_generation_jobs AS job
  JOIN public.quiz_publications AS publication ON publication.quiz_id = job.id
  WHERE job.id = target_quiz AND publication.withdrawn_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz is no longer public' USING ERRCODE = 'P0002';
  END IF;
  IF (before_time IS NULL) <> (before_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid comment page' USING ERRCODE = '22023';
  END IF;
  WITH page AS (
    SELECT comment.*, publication.private_revision + 1 AS publication_revision
    FROM public.quiz_comments AS comment
    JOIN public.quiz_publications AS publication ON publication.id = comment.publication_id
    WHERE comment.quiz_id = target_quiz
      AND (before_time IS NULL OR (comment.created_at, comment.id) < (before_time, before_id))
    ORDER BY comment.created_at DESC, comment.id DESC LIMIT 13
  ), visible AS (
    SELECT * FROM page ORDER BY created_at DESC, id DESC LIMIT 12
  )
  SELECT jsonb_build_object(
    'enabled', enabled, 'canPost', actor IS NOT NULL AND enabled,
    'canManage', actor = creator, 'isSignedIn', actor IS NOT NULL,
    'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', id, 'body', body, 'displayName', display_name, 'version', version,
      'createdAt', created_at, 'isEdited', version > 0, 'canEdit', owner_id = actor,
      'publicationRevision', publication_revision
    ) ORDER BY created_at DESC, id DESC) FROM visible), '[]'::jsonb),
    'nextCursor', CASE WHEN (SELECT count(*) FROM page) > 12 THEN (
      SELECT jsonb_build_object('createdAt', created_at, 'id', id)
      FROM visible ORDER BY created_at, id LIMIT 1
    ) ELSE NULL END
  ) INTO result;
  RETURN result;
END;
$$;

CREATE FUNCTION public.change_quiz_comment(
  target_quiz uuid, comment_id uuid, change_action text, expected_version integer DEFAULT 0,
  new_body text DEFAULT '', new_display_name text DEFAULT ''
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  publication_number integer;
  enabled boolean;
  creator uuid;
  saved public.quiz_comments;
  usage_count integer;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Sign in to comment' USING ERRCODE = '42501';
  END IF;
  IF change_action NOT IN ('create', 'edit', 'delete', 'close', 'open') OR change_action IS NULL THEN
    RAISE EXCEPTION 'Invalid comment action' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(actor::text));
  SELECT job.comments_enabled, job.owner_id INTO enabled, creator
  FROM public.quiz_generation_jobs AS job WHERE job.id = target_quiz FOR UPDATE;
  SELECT id INTO publication_number FROM public.quiz_publications
  WHERE quiz_id = target_quiz AND withdrawn_at IS NULL FOR SHARE;
  IF publication_number IS NULL THEN
    RAISE EXCEPTION 'Quiz is no longer public' USING ERRCODE = 'P0002';
  END IF;
  IF change_action IN ('close', 'open') THEN
    IF creator <> actor THEN
      RAISE EXCEPTION 'Only the quiz creator can change discussion settings' USING ERRCODE = '42501';
    END IF;
    UPDATE public.quiz_generation_jobs SET comments_enabled = (change_action = 'open')
    WHERE id = target_quiz;
    RETURN;
  END IF;
  IF comment_id IS NULL OR expected_version IS NULL OR expected_version < 0 THEN
    RAISE EXCEPTION 'Invalid comment' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO saved FROM public.quiz_comments WHERE id = comment_id FOR UPDATE;
  IF change_action = 'delete' AND saved.id IS NULL THEN RETURN; END IF;
  IF saved.id IS NOT NULL AND (saved.owner_id <> actor OR saved.quiz_id <> target_quiz) THEN
    RAISE EXCEPTION 'Comment not found' USING ERRCODE = 'P0002';
  END IF;
  IF change_action <> 'create' AND saved.id IS NULL THEN
    RAISE EXCEPTION 'Comment not found' USING ERRCODE = 'P0002';
  END IF;
  IF change_action <> 'delete' THEN
    IF NOT enabled THEN
      RAISE EXCEPTION 'Comments are closed' USING ERRCODE = 'PT409';
    END IF;
    IF new_body IS NULL OR length(btrim(new_body)) NOT BETWEEN 1 AND 2000
      OR new_display_name IS NULL OR length(btrim(new_display_name)) NOT BETWEEN 1 AND 60
      OR new_display_name ~* '[@<>[:cntrl:]]|://|www[.]' THEN
      RAISE EXCEPTION 'Enter a comment and display name' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF change_action = 'create' AND saved.id IS NOT NULL THEN
    IF saved.body = btrim(new_body) AND saved.display_name = btrim(new_display_name) THEN RETURN; END IF;
    RAISE EXCEPTION 'This comment was already posted' USING ERRCODE = 'PT409';
  END IF;
  IF saved.id IS NOT NULL AND saved.version <> expected_version THEN
    RAISE EXCEPTION 'This comment changed. Reload before editing.' USING ERRCODE = 'PT409';
  END IF;
  INSERT INTO public.quiz_comment_limits(owner_id, changes) VALUES (actor, 1)
  ON CONFLICT (owner_id) DO UPDATE SET
    changes = CASE WHEN quiz_comment_limits.window_start < now() - interval '1 hour'
      THEN 1 ELSE quiz_comment_limits.changes + 1 END,
    window_start = CASE WHEN quiz_comment_limits.window_start < now() - interval '1 hour'
      THEN now() ELSE quiz_comment_limits.window_start END
  RETURNING changes INTO usage_count;
  IF usage_count > 60 THEN
    RAISE EXCEPTION 'Try again after a short break' USING ERRCODE = 'PT429';
  END IF;
  IF change_action = 'create' THEN
    INSERT INTO public.quiz_comments(id, quiz_id, owner_id, publication_id, display_name, body)
    VALUES (comment_id, target_quiz, actor, publication_number, btrim(new_display_name), btrim(new_body));
  ELSIF change_action = 'edit' THEN
    UPDATE public.quiz_comments SET body = btrim(new_body), display_name = btrim(new_display_name),
      version = version + 1, updated_at = clock_timestamp() WHERE id = comment_id;
  ELSE
    DELETE FROM public.quiz_comments WHERE id = comment_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.read_quiz_comments(uuid, timestamptz, uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.change_quiz_comment(uuid, uuid, text, integer, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_quiz_comments(uuid, timestamptz, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_quiz_comment(uuid, uuid, text, integer, text, text)
  TO authenticated;
COMMIT;
