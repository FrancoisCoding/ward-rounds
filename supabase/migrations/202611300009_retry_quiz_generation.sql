BEGIN;

CREATE FUNCTION public.retry_quiz_generation(set_id uuid, quiz_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  student_id uuid := auth.uid();
  job_status text;
  original_sources uuid[];
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(student_id::text, 0));
  SELECT status, source_ids INTO job_status, original_sources
  FROM public.quiz_generation_jobs
  WHERE id = quiz_id AND study_set_id = set_id AND owner_id = student_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz not found' USING ERRCODE = 'P0002';
  END IF;
  IF job_status IN ('queued', 'processing') THEN RETURN quiz_id; END IF;
  IF job_status <> 'failed' OR EXISTS (
    SELECT 1 FROM public.quiz_generation_jobs
    WHERE study_set_id = set_id AND owner_id = student_id AND status IN ('queued', 'processing')
  ) THEN
    RAISE EXCEPTION 'Quiz cannot be retried yet' USING ERRCODE = '55000';
  END IF;
  IF (
    SELECT count(*) FROM public.study_sources
    WHERE id = ANY(original_sources) AND owner_id = student_id AND study_set_id = set_id
  ) <> cardinality(original_sources) OR NOT EXISTS (
    SELECT 1 FROM public.study_source_sections
    WHERE source_id = ANY(original_sources) AND owner_id = student_id AND has_text
  ) THEN
    RAISE EXCEPTION 'Original source text is unavailable' USING ERRCODE = '22000';
  END IF;
  IF (SELECT count(*) FROM public.quiz_generation_jobs
    WHERE owner_id = student_id AND status IN ('queued', 'processing')) >= 3 THEN
    RAISE EXCEPTION 'Too many active requests' USING ERRCODE = '54000';
  END IF;
  UPDATE public.quiz_generation_jobs
  SET status = 'queued', attempts = 0, available_at = now(), updated_at = now(),
    lease_id = NULL, lease_expires_at = NULL, error_message = NULL, storage_tokens = '{}'
  WHERE id = quiz_id;
  RETURN quiz_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.retry_quiz_generation(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.retry_quiz_generation(uuid, uuid) TO authenticated;

COMMIT;
