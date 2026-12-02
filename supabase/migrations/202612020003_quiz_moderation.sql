BEGIN;
ALTER TABLE public.quiz_generation_jobs ADD COLUMN moderation_hold boolean NOT NULL DEFAULT false;
GRANT SELECT (moderation_hold) ON public.quiz_generation_jobs TO authenticated;
CREATE TABLE public.quiz_moderators (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE public.quiz_reports (
  id uuid PRIMARY KEY,
  quiz_id uuid REFERENCES public.quiz_generation_jobs(id) ON DELETE SET NULL,
  comment_id uuid REFERENCES public.quiz_comments(id) ON DELETE SET NULL,
  publication_id integer REFERENCES public.quiz_publications(id) ON DELETE SET NULL,
  target_kind text NOT NULL CHECK (target_kind IN ('quiz', 'comment')),
  category text NOT NULL CHECK (category IN (
    'patient_privacy', 'private_material', 'incorrect_content', 'harassment', 'copyright', 'other'
  )),
  detail text NOT NULL CHECK (length(detail) BETWEEN 1 AND 2000),
  actor_hash text NOT NULL,
  reporter_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  quiz_title text NOT NULL,
  comment_body text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolution text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX quiz_reports_queue ON public.quiz_reports (
  status, (CASE WHEN category IN ('patient_privacy', 'private_material') THEN 0 ELSE 1 END),
  created_at, id
);
CREATE INDEX quiz_reports_actor ON public.quiz_reports(actor_hash, created_at);
CREATE TABLE public.quiz_moderation_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id uuid NOT NULL REFERENCES public.quiz_reports(id),
  actor_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('dismiss', 'remove_comment', 'take_down', 'release_hold')),
  note text NOT NULL CHECK (length(btrim(note)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.quiz_moderators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_moderation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_moderators, public.quiz_reports, public.quiz_moderation_events
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.is_quiz_moderator() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT FROM public.quiz_moderators
    WHERE user_id = (SELECT auth.uid()) AND enabled);
$$;

CREATE FUNCTION public.submit_public_quiz_report(
  report_id uuid, target_quiz uuid, target_comment uuid, reason text, report_detail text,
  visitor_hash text, reporter uuid
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  publication public.quiz_publications;
  saved public.quiz_reports;
  body text;
BEGIN
  IF report_id IS NULL OR reason IS NULL OR reason NOT IN (
    'patient_privacy', 'private_material', 'incorrect_content', 'harassment', 'copyright', 'other'
  ) OR report_detail IS NULL OR length(btrim(report_detail)) NOT BETWEEN 1 AND 2000
    OR visitor_hash IS NULL OR visitor_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Enter a valid report' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(visitor_hash));
  PERFORM 1 FROM public.quiz_generation_jobs WHERE id = target_quiz FOR KEY SHARE;
  SELECT * INTO publication FROM public.quiz_publications
    WHERE quiz_id = target_quiz AND withdrawn_at IS NULL FOR SHARE;
  IF publication.id IS NULL THEN
    RAISE EXCEPTION 'Quiz is no longer public' USING ERRCODE = 'P0002';
  END IF;
  IF target_comment IS NOT NULL THEN
    SELECT comment.body INTO body FROM public.quiz_comments AS comment
    WHERE comment.id = target_comment AND comment.quiz_id = target_quiz;
    IF NOT FOUND THEN RAISE EXCEPTION 'Comment not found' USING ERRCODE = 'P0002'; END IF;
  END IF;
  SELECT * INTO saved FROM public.quiz_reports WHERE id = report_id;
  IF saved.id IS NOT NULL THEN
    IF saved.actor_hash = visitor_hash AND saved.quiz_id = target_quiz
      AND saved.comment_id IS NOT DISTINCT FROM target_comment
      AND saved.category = reason AND saved.detail = btrim(report_detail) THEN RETURN; END IF;
    RAISE EXCEPTION 'This report was already submitted' USING ERRCODE = 'PT409';
  END IF;
  IF (SELECT count(*) FROM public.quiz_reports
    WHERE actor_hash = visitor_hash AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'Try again after a short break' USING ERRCODE = 'PT429';
  END IF;
  INSERT INTO public.quiz_reports(id, quiz_id, comment_id, publication_id, target_kind,
    category, detail, actor_hash, reporter_id, quiz_title, comment_body)
  VALUES (report_id, target_quiz, target_comment, publication.id,
    CASE WHEN target_comment IS NULL THEN 'quiz' ELSE 'comment' END,
    reason, btrim(report_detail), visitor_hash, reporter, publication.snapshot->>'title', body);
END;
$$;

CREATE FUNCTION public.read_moderation_queue(queue_status text DEFAULT 'open', page_number integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.is_quiz_moderator() THEN
    RAISE EXCEPTION 'Moderator access required' USING ERRCODE = '42501';
  END IF;
  IF queue_status IS NULL OR queue_status NOT IN ('open', 'resolved')
    OR page_number IS NULL OR page_number NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Invalid queue page' USING ERRCODE = '22023';
  END IF;
  WITH page AS (
    SELECT report.id, report.quiz_title, report.category, report.target_kind, report.created_at,
      report.status, report.resolution,
      CASE WHEN report.category IN ('patient_privacy', 'private_material') THEN 0 ELSE 1 END AS priority,
      coalesce(job.moderation_hold, false) AS has_hold,
      report.quiz_id IS NOT NULL AS has_quiz
    FROM public.quiz_reports AS report
    LEFT JOIN public.quiz_generation_jobs AS job ON job.id = report.quiz_id
    WHERE report.status = queue_status
    ORDER BY CASE WHEN report.category IN ('patient_privacy', 'private_material') THEN 0 ELSE 1 END,
      report.created_at, report.id LIMIT 13 OFFSET ((page_number - 1) * 12)
  ), visible AS (SELECT * FROM page ORDER BY priority, created_at, id LIMIT 12)
  SELECT jsonb_build_object(
    'items', coalesce((SELECT jsonb_agg(to_jsonb(visible) ORDER BY priority, created_at, id) FROM visible), '[]'::jsonb),
    'hasMore', (SELECT count(*) FROM page) > 12
  ) INTO result;
  RETURN result;
END;
$$;

CREATE FUNCTION public.read_moderation_report(target_report uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.is_quiz_moderator() THEN
    RAISE EXCEPTION 'Moderator access required' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'id', report.id, 'title', report.quiz_title, 'category', report.category,
    'detail', report.detail, 'targetKind', report.target_kind, 'commentBody', report.comment_body,
    'status', report.status, 'resolution', report.resolution,
    'hasHold', coalesce(job.moderation_hold, false), 'hasQuiz', job.id IS NOT NULL,
    'evidence', publication.snapshot,
    'events', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'action', event.action, 'note', event.note, 'createdAt', event.created_at
    ) ORDER BY event.created_at, event.id)
      FROM public.quiz_moderation_events AS event WHERE event.report_id = report.id), '[]'::jsonb)
  ) INTO result
  FROM public.quiz_reports AS report
  LEFT JOIN public.quiz_generation_jobs AS job ON job.id = report.quiz_id
  LEFT JOIN public.quiz_publications AS publication ON publication.id = report.publication_id
  WHERE report.id = target_report;
  IF result IS NULL THEN RAISE EXCEPTION 'Report not found' USING ERRCODE = 'P0002'; END IF;
  RETURN result;
END;
$$;

CREATE FUNCTION public.resolve_quiz_report(target_report uuid, resolution_action text, moderator_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  saved public.quiz_reports;
  target_quiz uuid;
BEGIN
  IF NOT public.is_quiz_moderator() THEN
    RAISE EXCEPTION 'Moderator access required' USING ERRCODE = '42501';
  END IF;
  IF resolution_action IS NULL OR resolution_action NOT IN (
    'dismiss', 'remove_comment', 'take_down', 'release_hold'
  ) OR moderator_note IS NULL OR length(btrim(moderator_note)) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Choose an action and enter a moderation note' USING ERRCODE = '22023';
  END IF;
  SELECT quiz_id INTO target_quiz FROM public.quiz_reports WHERE id = target_report;
  PERFORM 1 FROM public.quiz_generation_jobs WHERE id = target_quiz FOR UPDATE;
  SELECT * INTO saved FROM public.quiz_reports WHERE id = target_report FOR UPDATE;
  IF saved.id IS NULL THEN RAISE EXCEPTION 'Report not found' USING ERRCODE = 'P0002'; END IF;
  IF resolution_action = 'release_hold' THEN
    IF NOT EXISTS (
      SELECT FROM public.quiz_generation_jobs WHERE id = saved.quiz_id AND moderation_hold
    ) THEN RAISE EXCEPTION 'The moderation hold has already changed' USING ERRCODE = 'PT409'; END IF;
    UPDATE public.quiz_generation_jobs SET moderation_hold = false WHERE id = saved.quiz_id;
  ELSE
    IF saved.status <> 'open' THEN
      IF saved.resolution = resolution_action THEN RETURN; END IF;
      RAISE EXCEPTION 'This report was already resolved' USING ERRCODE = 'PT409';
    END IF;
    IF resolution_action = 'remove_comment' THEN
      IF saved.target_kind <> 'comment' THEN
        RAISE EXCEPTION 'This report concerns a quiz' USING ERRCODE = '22023';
      END IF;
      DELETE FROM public.quiz_comments WHERE id = saved.comment_id;
    ELSIF resolution_action = 'take_down' THEN
      IF saved.quiz_id IS NULL THEN
        RAISE EXCEPTION 'This quiz was already deleted' USING ERRCODE = 'PT409';
      END IF;
      UPDATE public.quiz_generation_jobs SET moderation_hold = true WHERE id = saved.quiz_id;
      UPDATE public.quiz_publications SET withdrawn_at = now()
      WHERE quiz_id = saved.quiz_id AND withdrawn_at IS NULL;
      UPDATE public.public_quiz_runs SET revoked_at = now() WHERE quiz_id = saved.quiz_id;
    END IF;
    UPDATE public.quiz_reports SET status = 'resolved', resolution = resolution_action,
      resolved_at = now() WHERE id = target_report;
  END IF;
  INSERT INTO public.quiz_moderation_events(report_id, actor_id, action, note)
  VALUES (target_report, (SELECT auth.uid()), resolution_action, btrim(moderator_note));
END;
$$;

CREATE FUNCTION public.enforce_quiz_moderation_hold() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF EXISTS (SELECT FROM public.quiz_generation_jobs WHERE id = NEW.quiz_id AND moderation_hold) THEN
    RAISE EXCEPTION 'This quiz is on moderation hold' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER enforce_quiz_moderation_hold BEFORE INSERT ON public.quiz_publications
FOR EACH ROW EXECUTE FUNCTION public.enforce_quiz_moderation_hold();

REVOKE ALL ON FUNCTION public.is_quiz_moderator() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_public_quiz_report(uuid, uuid, uuid, text, text, text, uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.read_moderation_queue(text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.read_moderation_report(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.resolve_quiz_report(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_quiz_moderation_hold() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_quiz_moderator() TO authenticated;
GRANT EXECUTE ON FUNCTION public.read_moderation_queue(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.read_moderation_report(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_quiz_report(uuid, text, text) TO authenticated;
COMMIT;
