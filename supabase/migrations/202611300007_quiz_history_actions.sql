BEGIN;

ALTER TABLE public.quiz_generation_jobs
  DROP CONSTRAINT quiz_generation_jobs_status_check,
  ADD CONSTRAINT quiz_generation_jobs_status_check
    CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'cancelled'));

CREATE FUNCTION public.manage_quiz_generation(set_id uuid, quiz_id uuid, action text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  student_id uuid := auth.uid();
  current_status text;
BEGIN
  IF action IS NULL OR action NOT IN ('cancel', 'delete') THEN
    RAISE EXCEPTION 'Invalid quiz action' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(student_id::text, 0));
  SELECT status INTO current_status
  FROM public.quiz_generation_jobs
  WHERE id = quiz_id AND study_set_id = set_id AND owner_id = student_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz not found' USING ERRCODE = 'P0002';
  END IF;

  IF action = 'cancel' THEN
    IF current_status = 'cancelled' THEN RETURN; END IF;
    IF current_status NOT IN ('queued', 'processing') THEN
      RAISE EXCEPTION 'Quiz is no longer active' USING ERRCODE = '55000';
    END IF;
    UPDATE public.quiz_generation_jobs
    SET status = 'cancelled', lease_id = NULL, lease_expires_at = NULL,
      storage_tokens = '{}', updated_at = now(), error_message = NULL
    WHERE id = quiz_id;
  ELSE
    IF current_status IN ('queued', 'processing') THEN
      RAISE EXCEPTION 'Cancel this quiz before deleting it' USING ERRCODE = '55000';
    END IF;
    DELETE FROM public.quiz_generation_jobs WHERE id = quiz_id;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.manage_quiz_generation(uuid, uuid, text)
  FROM public, anon;
GRANT EXECUTE ON FUNCTION public.manage_quiz_generation(uuid, uuid, text)
  TO authenticated;

COMMIT;
